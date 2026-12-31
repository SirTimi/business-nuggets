import { randomBytes } from "node:crypto";

import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import { db } from "../prisma/db";
import { TopUpsService, TOP_UP_PLAN_PREFIX } from "../topups/topups.service";
import { GRACE_MS, buildPeriods, membershipAt, monthsForCycle, type Membership, type Purchase } from "./membership-periods";

/*
 * A member's subscription state, worked out from what they have paid for.
 *
 * The four fields on the member's row (tier, plan, status, expiry) are a
 * stored copy of that answer. They are rewritten here:
 *
 *  - when a payment is verified, a grant is made, or an entry is refunded or
 *    revoked (refreshMember), and
 *  - when the answer changes simply because time has passed: a plan ends, a
 *    queued plan takes over, the grace period runs out (refreshDueMembers,
 *    started every minute by the same checks that publish scheduled Nuggets).
 *
 * Before, nothing touched the row after the last payment, so an expired
 * member stayed "active premium" in admin counts and campaign audiences
 * until they paid again.
 */

/** Entries on the payments list that are not Paystack payments. */
export const GRANT_PROVIDER = "grant";
export const MAX_GRANT_MONTHS = 36;
/** First key of the per-member lock held while a membership is worked out and stored. */
const MEMBERSHIP_LOCK = 4202;

type StoredMember = {
  id: number;
  membershipTier: string;
  subscriptionPlan: string;
  subscriptionStatus: string;
  subscriptionExpiresAt: string | null;
};

type Transaction = Awaited<ReturnType<typeof db.orm.public.BillingTransaction.all>>[number];

@Injectable()
export class MembershipService {
  private readonly logger = new Logger(MembershipService.name);

  constructor(private readonly topups: TopUpsService) {}

  /** Recomputes one member from their paid entries and stores the result. */
  async refreshMember(userId: number, now = Date.now()) {
    const plans = await db.orm.public.SubscriptionPlan.all();

    /*
      One refresh at a time per member, and each reads the entries after it
      has the lock. Without this, a refresh that read the entries just before
      a refund could write its older answer after the refund's own refresh,
      and hand the access back. Different members never wait on each other.
    */
    return db.transaction(async (tx) => {
      await tx.execute(db.raw.sql`
        SELECT pg_advisory_xact_lock(${MEMBERSHIP_LOCK}::int, ${userId}::int)
      `.affectedCount().build());

      const user = await tx.orm.public.User.where({ id: userId }).first();
      if (!user) throw new NotFoundException("User not found.");
      const transactions = await tx.orm.public.BillingTransaction.where({ userId }).all();

      return this.settle(tx, user, transactions, plans, now);
    });
  }

  private async settle(
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    user: StoredMember,
    transactions: Array<{ planSlug: string; status: string; periodMonths: number | null; paidAt: string | null; createdAt: string }>,
    plans: Array<{ slug: string; billingCycle: string }>,
    now: number,
  ) {
    const userId = user.id;

    const cycleBySlug = new Map(plans.map((plan) => [plan.slug, plan.billingCycle]));
    const purchases: Purchase[] = [];

    // Entries that were refunded or revoked give nothing, but they show the
    // member's time came from entries (see the fallback below).
    let withdrawn = false;

    for (const transaction of transactions) {
      if (transaction.planSlug.startsWith(TOP_UP_PLAN_PREFIX)) continue;
      if (transaction.status === "refunded" || transaction.status === "revoked") withdrawn = true;
      if (transaction.status !== "paid") continue;
      // What the purchase bought was fixed at checkout. Payments older than
      // that record fall back to the plan's cycle as it is today.
      const months = transaction.periodMonths ?? monthsForCycle(cycleBySlug.get(transaction.planSlug));
      if (!months) continue;
      purchases.push({ planSlug: transaction.planSlug, paidAt: transaction.paidAt || transaction.createdAt, months });
    }

    let membership = membershipAt(buildPeriods(purchases), now);

    if (!membership && withdrawn) {
      // Everything the member had was refunded or revoked: it ends now.
      membership = { planSlug: "free", status: "expired", tier: "free", expiresAt: new Date(now).toISOString(), recheckAt: null };
    }

    // A member with a stored expiry and no entry of any kind behind it (set
    // by hand before grants existed): the stored expiry stands, and still runs out.
    if (!membership) membership = this.fromStoredExpiry(user, now);

    if (!membership) {
      return {
        membershipTier: user.membershipTier,
        subscriptionPlan: user.subscriptionPlan,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionExpiresAt: user.subscriptionExpiresAt,
      };
    }

    const stored = {
      membershipTier: membership.tier,
      subscriptionPlan: membership.planSlug,
      subscriptionStatus: membership.status,
      subscriptionExpiresAt: membership.expiresAt,
      subscriptionRecheckAt: membership.recheckAt,
    };

    await tx.orm.public.User.where({ id: userId }).update(stored);

    return {
      membershipTier: stored.membershipTier,
      subscriptionPlan: stored.subscriptionPlan,
      subscriptionStatus: stored.subscriptionStatus,
      subscriptionExpiresAt: stored.subscriptionExpiresAt,
    };
  }

  private fromStoredExpiry(
    user: { subscriptionPlan: string; subscriptionStatus: string; subscriptionExpiresAt: string | null },
    now: number,
  ): Membership | null {
    const expires = Date.parse(user.subscriptionExpiresAt ?? "");
    if (!Number.isFinite(expires) || !user.subscriptionPlan || user.subscriptionPlan === "free") return null;
    if (!["active", "grace"].includes(user.subscriptionStatus)) return null;

    const expiresAt = new Date(expires).toISOString();
    if (now < expires) return { planSlug: user.subscriptionPlan, status: "active", tier: "premium", expiresAt, recheckAt: expiresAt };
    if (now < expires + GRACE_MS) {
      return { planSlug: user.subscriptionPlan, status: "grace", tier: "premium", expiresAt, recheckAt: new Date(expires + GRACE_MS).toISOString() };
    }
    return { planSlug: "free", status: "expired", tier: "free", expiresAt, recheckAt: null };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleDueMembers() {
    await this.refreshDueMembers().catch((error) =>
      this.logger.error("Could not refresh due memberships", error instanceof Error ? error.stack : undefined),
    );
  }

  /**
   * Recomputes every member whose stored state is due to change. Safe to run
   * from several server copies at once: each recomputation is the same pure
   * answer written again.
   */
  async refreshDueMembers(now = Date.now(), limit = 200) {
    const moment = new Date(now).toISOString();
    const due = await db.runtime().query(
      db.raw.sql`
        SELECT "id" FROM "User"
        WHERE "subscriptionRecheckAt" <= ${moment}::timestamptz
           OR (
             -- Members from before the recheck time was recorded.
             "subscriptionRecheckAt" IS NULL
             AND "subscriptionExpiresAt" IS NOT NULL
             AND "subscriptionStatus" IN ('active', 'grace')
           )
        ORDER BY "subscriptionRecheckAt" NULLS FIRST, "id"
        LIMIT ${limit}::int
      `
        .returnsRow({ id: "pg/int4@1" })
        .build(),
    );

    let refreshed = 0;
    for (const { id } of due) {
      try {
        await this.refreshMember(id, now);
        refreshed += 1;
      } catch (error) {
        this.logger.error(`Could not refresh member ${id}`, error instanceof Error ? error.stack : undefined);
      }
    }
    return refreshed;
  }

  /* =========================================================
     ADMIN: COMPLIMENTARY MEMBERSHIP
  ========================================================= */

  /**
   * Gives a member a paid plan for a number of months without a payment.
   * It is recorded on the payments list as an entry of zero, so it follows
   * every rule a payment follows (stacking, expiry, grace) and leaves a
   * trace of who was given what and why.
   */
  async grant(input: { userId: number; planSlug: string; months: number; note: string }) {
    const planSlug = input.planSlug.trim().toLowerCase();
    const [user, plan] = await Promise.all([
      db.orm.public.User.where({ id: input.userId }).first(),
      db.orm.public.SubscriptionPlan.where({ slug: planSlug }).first(),
    ]);

    if (!user) throw new NotFoundException("Member not found.");
    if (!plan) throw new NotFoundException("Subscription plan not found.");
    if (plan.billingCycle === "free" || plan.priceCents <= 0) {
      throw new BadRequestException("Choose a paid plan to grant. The free plan needs no grant.");
    }

    const created = await db.orm.public.BillingTransaction.create({
      userId: user.id,
      planSlug: plan.slug,
      amountCents: 0,
      currency: plan.currency,
      status: "paid",
      provider: GRANT_PROVIDER,
      providerReference: `grant-${user.id}-${Date.now()}-${randomBytes(4).toString("hex")}`,
      paidAt: new Date().toISOString(),
      periodMonths: input.months,
      note: input.note.trim(),
    });

    const membership = await this.refreshMember(user.id);
    return { transaction: created, membership };
  }

  /* =========================================================
     ADMIN AND WEBHOOK: TAKING AN ENTRY BACK
  ========================================================= */

  /**
   * Withdraws what a paid entry gave: a refunded payment, or a grant taken
   * back. The entry stays on the list with its new status; the member is
   * recomputed without it. For a Top-up, the unspent credits of that
   * purchase are withdrawn (Nuggets already opened with it stay opened).
   */
  async withdraw(transactionId: number, status: "refunded" | "revoked", note: string) {
    const transaction = await db.orm.public.BillingTransaction.where({ id: transactionId }).first();
    if (!transaction) throw new NotFoundException("Payment entry not found.");

    const isGrant = transaction.provider === GRANT_PROVIDER;
    if (status === "revoked" && !isGrant) throw new BadRequestException("Only a complimentary grant can be revoked. Mark a payment as refunded instead.");
    if (status === "refunded" && isGrant) throw new BadRequestException("A complimentary grant has no payment to refund. Revoke it instead.");
    if (transaction.status === status) return this.afterWithdrawal(transaction, false);
    if (transaction.status !== "paid") throw new ConflictException(`This entry is ${transaction.status}, not paid, so there is nothing to take back.`);

    await db.orm.public.BillingTransaction.where({ id: transaction.id }).update({
      status,
      note: [transaction.note, note.trim()].filter(Boolean).join(" | ") || null,
    });

    return this.afterWithdrawal(transaction, true);
  }

  private async afterWithdrawal(transaction: Transaction, changed: boolean) {
    if (transaction.planSlug.startsWith(TOP_UP_PLAN_PREFIX)) {
      const withdrawn = transaction.providerReference
        ? await this.topups.withdrawLot(transaction.providerReference)
        : 0;
      return { changed, creditsWithdrawn: withdrawn, membership: null };
    }
    return { changed, creditsWithdrawn: 0, membership: await this.refreshMember(transaction.userId) };
  }

  /** A full refund reported by Paystack for one of our payments. Unknown references are ignored. */
  async refundByReference(reference: string, refundedAmount: number, note: string) {
    const transaction = await db.orm.public.BillingTransaction.where({ providerReference: reference }).first();
    if (!transaction || transaction.provider === GRANT_PROVIDER) return { handled: false as const };

    // A partial refund leaves the purchase standing; it is noted for the admin.
    if (!(refundedAmount >= transaction.amountCents)) {
      await db.orm.public.BillingTransaction.where({ id: transaction.id }).update({
        note: [transaction.note, `Partial refund of ${refundedAmount} reported by Paystack; membership unchanged.`].filter(Boolean).join(" | "),
      });
      return { handled: true as const, full: false };
    }

    if (transaction.status !== "paid" && transaction.status !== "refunded") return { handled: false as const };
    await this.withdraw(transaction.id, "refunded", note);
    return { handled: true as const, full: true };
  }
}
