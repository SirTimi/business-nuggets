import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";

import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import { db } from "../prisma/db";
import { MembershipService } from "../subscriptions/membership.service";
import { monthsForCycle } from "../subscriptions/membership-periods";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { TopUpsService, TOP_UP_PLAN_PREFIX } from "../topups/topups.service";
import { GRANT_PROVIDER } from "../subscriptions/membership.service";
import { PaymentNoticesService, cardLabel, formatDay } from "./payment-notices.service";

type PaystackInitializeResponse = {
  status: boolean;
  message?: string;
  data?: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
};

type PaystackAuthorization = {
  authorization_code?: string | null;
  reusable?: boolean | null;
  channel?: string | null;
  last4?: string | null;
  card_type?: string | null;
  brand?: string | null;
  bank?: string | null;
};

type PaystackVerifyResponse = {
  status: boolean;
  message?: string;
  data?: {
    status: string;
    reference: string;
    amount: number;
    currency: string;
    paid_at?: string | null;
    // Present on card payments: the token a later charge can use.
    authorization?: PaystackAuthorization | null;
    customer?: { email?: string | null } | null;
  };
};

// POST /transaction/charge_authorization. Either the charge was attempted
// (data.status says how it went) or the bank wants the customer present
// (data.paused, with a page to send them to).
type PaystackChargeResponse = {
  status: boolean;
  message?: string;
  data?: {
    status?: string;
    reference?: string;
    paused?: boolean;
    authorization_url?: string;
    gateway_response?: string;
  };
};

type PaystackWebhookEvent = {
  event?: string;
  data?: {
    // charge.success
    reference?: string;
    // refund.processed
    transaction_reference?: string;
    refund_reference?: string;
    amount?: string | number;
  };
};

/** An automatic renewal is charged this long before the plan ends. */
export const AUTO_RENEW_LEAD_MS = 24 * 60 * 60 * 1000;
/** The note on an entry made by an automatic renewal. */
const RENEWAL_NOTE = "Automatic renewal";
/** Paystack statuses that mean "not finished yet", as opposed to failed. */
const IN_FLIGHT_STATUSES = ["pending", "processing", "queued", "ongoing"];
/** How long a renewal charge may stay unanswered before it is closed as failed. */
const AWAITING_LIMIT_MS = 6 * 60 * 60 * 1000;

export type RenewalOutcome =
  | { renewed: true; reference: string }
  /** No charge was made. */
  | { renewed: false; awaiting?: undefined; reason: string }
  /** The charge was sent and its result is not known yet. Nothing must be said to the member. */
  | { renewed: false; awaiting: true; reference: string; reason: string };

@Injectable()
export class PaymentsService {
  private readonly paystackBaseUrl =
    "https://api.paystack.co";

  constructor(
    private readonly subscriptionsService:
      SubscriptionsService,
    private readonly topups: TopUpsService,
    private readonly membership: MembershipService,
    private readonly notices: PaymentNoticesService,
  ) {}

  private readonly logger = new Logger(PaymentsService.name);

  async getPlans() {
    return this.subscriptionsService.getPublicPlans();
  }

  async initializePayment(userId: number, planSlug: string, autoRenew = false) {
    const normalizedPlanSlug = planSlug?.trim().toLowerCase();
    if (!normalizedPlanSlug) throw new BadRequestException("Choose a subscription plan or Top-up bundle.");

    const isTopUp = normalizedPlanSlug.startsWith(TOP_UP_PLAN_PREFIX);
    const user = await db.orm.public.User.where({ id: userId }).first();
    if (!user) throw new NotFoundException("User not found.");

    const reference = `bnb-${userId}-${Date.now()}-${randomBytes(5).toString("hex")}`;
    let amountCents: number;
    let currency: string;
    // What this purchase buys is fixed now: a later edit to the plan's
    // billing cycle must not change what this payment paid for.
    let periodMonths: number | null = null;
    if (isTopUp) {
      const slug = normalizedPlanSlug.slice(TOP_UP_PLAN_PREFIX.length);
      // Snapshot credit count and price once: admin price edits cannot affect pending orders.
      const bundle = await this.topups.saveOrder(reference, userId, slug);
      amountCents = bundle.priceCents;
      currency = bundle.currency.toUpperCase();
    } else {
      await this.subscriptionsService.getPublicPlans();
      const plan = await db.orm.public.SubscriptionPlan.where({ slug: normalizedPlanSlug }).first();
      if (!plan || !plan.active) throw new NotFoundException("Subscription plan not found.");
      if (plan.priceCents <= 0 || plan.billingCycle === "free")
        throw new BadRequestException("The free plan does not require payment.");
      amountCents = plan.priceCents;
      currency = plan.currency.toUpperCase();
      periodMonths = monthsForCycle(plan.billingCycle);
      if (!periodMonths) throw new BadRequestException("This plan has an unsupported billing cycle.");
    }

    await db.orm.public.BillingTransaction.create({
      userId,
      planSlug: normalizedPlanSlug,
      amountCents, currency, status: "pending", provider: "paystack",
      providerReference: reference, paidAt: null,
      periodMonths,
      // The member's choice at checkout. It only takes effect if this
      // payment succeeds with a card that can be charged again.
      autoRenew: !isTopUp && autoRenew === true,
    });
    const callbackUrl = process.env.PAYSTACK_CALLBACK_URL ||
      `${process.env.FRONTEND_URL || "https://businessnuggets.com.ng"}/payment/callback`;
    try {
      const payload = await this.initializeWithPaystack({
        email: user.email, amount: amountCents, currency, reference, callbackUrl,
        metadata: { userId, planSlug: normalizedPlanSlug },
      });
      return { provider: "paystack", authorizationUrl: payload.authorization_url,
        accessCode: payload.access_code, reference: payload.reference, purchaseType: isTopUp ? "topup" : "subscription" };
    } catch (error) {
      await db.orm.public.BillingTransaction.where({ providerReference: reference }).update({ status: "failed" });
      throw error;
    }
  }

  async verifyPaymentForUser(
    userId: number,
    reference: string,
  ) {
    return this.verifyAndFulfill(
      reference,
      userId,
    );
  }

  async handleWebhook(
    rawBody: Buffer,
    signature: string | undefined,
    event: PaystackWebhookEvent,
  ) {
    this.assertValidWebhookSignature(
      rawBody,
      signature,
    );

    // A refund that Paystack has completed takes back what the payment gave.
    if (event.event === "refund.processed") {
      const refunded = event.data?.transaction_reference;
      if (refunded) {
        await this.membership.refundByReference(
          refunded,
          Number(event.data?.amount),
          `Refund processed by Paystack${event.data?.refund_reference ? ` (${event.data.refund_reference})` : ""}.`,
        );
      }
      return {
        received: true,
      };
    }

    if (
      event.event !==
      "charge.success"
    ) {
      return {
        received: true,
      };
    }

    const reference =
      event.data?.reference;

    if (!reference) {
      return {
        received: true,
      };
    }

    const transaction =
      await db.orm.public.BillingTransaction
        .where({
          providerReference:
            reference,
        })
        .first();

    if (!transaction) {
      return {
        received: true,
      };
    }

    await this.verifyAndFulfill(
      reference,
    );

    return {
      received: true,
    };
  }

  private async verifyAndFulfill(
    reference: string,
    expectedUserId?: number,
  ) {
    const normalizedReference =
      reference?.trim();

    if (!normalizedReference) {
      throw new BadRequestException(
        "Payment reference is required.",
      );
    }

    const transaction =
      await db.orm.public.BillingTransaction
        .where({
          providerReference:
            normalizedReference,
        })
        .first();

    if (!transaction) {
      throw new NotFoundException(
        "Payment transaction not found.",
      );
    }

    if (
      expectedUserId !==
        undefined &&
      transaction.userId !==
        expectedUserId
    ) {
      throw new UnauthorizedException(
        "This payment does not belong to your account.",
      );
    }

    /*
      A payment that was refunded or revoked stays that way. Paystack goes on
      reporting the original charge as successful (always, for a refund sent
      by bank transfer), so checking it again must not hand the access back.
    */
    if (
      transaction.status === "refunded" ||
      transaction.status === "revoked"
    ) {
      throw new BadRequestException(
        "This payment was refunded, so it no longer gives access.",
      );
    }

    const verified =
      await this.verifyWithPaystack(
        normalizedReference,
      );

    if (
      verified.status !==
      "success"
    ) {
      // An entry that is already paid or refunded keeps that status.
      if (!["paid", "refunded", "revoked"].includes(transaction.status)) {
        await db.orm.public.BillingTransaction
          .where({
            id:
              transaction.id,
          })
          .update({
            status:
              verified.status ||
              "failed",
          });
      }

      throw new BadRequestException(
        "Payment has not been completed successfully.",
      );
    }

    const expectedCurrency =
      transaction.currency.toUpperCase();

    if (
      verified.reference !==
        normalizedReference ||
      verified.amount !==
        transaction.amountCents ||
      verified.currency.toUpperCase() !==
        expectedCurrency
    ) {
      await db.orm.public.BillingTransaction
        .where({
          id:
            transaction.id,
        })
        .update({
          status:
            "mismatch",
        });

      throw new BadRequestException(
        "Payment verification did not match the expected transaction.",
      );
    }

    const paidAt =
      verified.paid_at &&
      !Number.isNaN(
        new Date(
          verified.paid_at,
        ).getTime(),
      )
        ? new Date(
            verified.paid_at,
          ).toISOString()
        : new Date()
            .toISOString();

    // The callback page and Paystack's webhook both confirm the same payment,
    // often within the same second. Exactly one of them moves it to "paid";
    // that one sends the receipt and saves the card. What the payment gives
    // (credits, membership) is applied by both, because applying it twice
    // changes nothing.
    const marked = await db.runtime().execute(
      db.raw.sql`
        UPDATE "BillingTransaction"
        SET "status" = 'paid', "paidAt" = ${paidAt}::timestamptz, "updatedAt" = NOW()
        WHERE "id" = ${transaction.id} AND "status" NOT IN ('paid', 'refunded', 'revoked')
      `
        .affectedCount()
        .build(),
    );
    const firstConfirmation = marked.affectedRows === 1;

    if (!firstConfirmation) {
      // Either it was confirmed already, or it was refunded while Paystack
      // was being asked. A refund wins: nothing more is given for it.
      const current = await db.orm.public.BillingTransaction.where({ id: transaction.id }).first();
      if (current?.status === "refunded" || current?.status === "revoked") {
        throw new BadRequestException("This payment was refunded, so it no longer gives access.");
      }
    }

    if (transaction.planSlug.startsWith(TOP_UP_PLAN_PREFIX)) {
      const topUp = await this.topups.grantVerifiedCredits(normalizedReference, transaction.userId);
      if (firstConfirmation) {
        await this.afterFirstConfirmation(transaction, paidAt, {
          item: `Top-up: ${topUp.wallet.lots.find((lot) => lot.reference === normalizedReference)?.totalCredits ?? ""} Nugget credits`.replace("  ", " "),
          outcome: `You now have ${topUp.wallet.balance} Top-up credits. Each expires 3 months after purchase.`,
        });
      }
      return {
        success: true,
        reference: normalizedReference,
        transactionStatus: "paid",
        purchaseType: "topup",
        topUp,
      };
    }

    if (firstConfirmation) await this.saveCardChoice(transaction, verified);
    // Read back what is stored, so the callback page and the webhook report
    // the same thing whichever of them confirmed the payment first.
    const stored = await db.orm.public.BillingTransaction.where({ id: transaction.id }).first();
    const autoRenew = {
      requested: Boolean(stored?.autoRenew),
      enabled: Boolean(stored?.autoRenew && stored.authorizationCode),
      cardLabel: stored?.authorizationCode ? stored.cardLabel ?? null : null,
    };

    const membership =
      await this.membership.refreshMember(
        transaction.userId,
      );
    // Unused Top-up credits carry over a renewal or upgrade: the member paid
    // for them separately. They still expire three months after purchase.

    if (firstConfirmation) {
      const plan = await db.orm.public.SubscriptionPlan.where({ slug: transaction.planSlug }).first();
      const months = transaction.periodMonths;
      await this.afterFirstConfirmation(transaction, paidAt, {
        item: `${plan?.name ?? transaction.planSlug}${months ? ` (${months} ${months === 1 ? "month" : "months"})` : ""}`,
        outcome: membership.subscriptionExpiresAt ? `Your paid access now runs until ${formatDay(membership.subscriptionExpiresAt)}.` : "Your paid access is active.",
        autoRenewLine: autoRenew.enabled
          ? `Automatic renewal is on: ${autoRenew.cardLabel} will be charged the day before your plan ends. You can turn it off on your membership page.`
          : autoRenew.requested
            ? "Automatic renewal could not be set up, because this payment method cannot be charged again without you. You will get a reminder before your plan ends."
            : undefined,
      });
    }

    return {
      success: true,
      reference:
        normalizedReference,
      transactionStatus:
        "paid",
      membership,
      autoRenew,
    };
  }

  /** The receipt for a payment confirmed for the first time. Never fails the payment. */
  private async afterFirstConfirmation(
    transaction: { userId: number; amountCents: number; currency: string; providerReference: string | null },
    paidAt: string,
    details: { item: string; outcome: string; autoRenewLine?: string },
  ) {
    try {
      const user = await db.orm.public.User.where({ id: transaction.userId }).first();
      if (!user) return;
      await this.notices.receipt(user, {
        ...details,
        amountCents: transaction.amountCents,
        currency: transaction.currency,
        reference: transaction.providerReference ?? "",
        paidAt,
      });
    } catch (error) {
      this.logger.error("Could not send a payment receipt", error instanceof Error ? error.stack : undefined);
    }
  }

  /*
    Records what the member chose about automatic renewal with this payment.

    Ticked, and paid with a card that can be charged again: the card's token
    is kept on this payment. Otherwise auto-renew is off, and any token kept
    from an earlier payment is erased: the member's latest choice wins, and
    no token is held for a member who is not using it.
  */
  private async saveCardChoice(
    transaction: { id: number; userId: number; autoRenew: boolean },
    verified: NonNullable<PaystackVerifyResponse["data"]>,
  ) {
    const authorization = verified.authorization ?? undefined;
    const reusable = Boolean(transaction.autoRenew && authorization?.reusable === true && authorization.authorization_code);

    try {
      // This payment keeps its own "renew automatically" tick: it records what
      // the member asked for even when the card turned out not to be reusable.
      await this.forgetSavedCards(transaction.userId, transaction.id);

      if (!reusable) return { enabled: false, cardLabel: null };

      const user = await db.orm.public.User.where({ id: transaction.userId }).first();
      const label = cardLabel(authorization);
      // Paystack only accepts the token together with the email it was created under.
      const email = verified.customer?.email || user?.email || "";

      // Saved only while this payment's "renew automatically" tick still
      // stands. If the member turned it off while the payment was being
      // confirmed, the tick is gone and nothing is saved: one statement, so
      // the two cannot cross.
      const saved = await db.runtime().execute(
        db.raw.sql`
          UPDATE "BillingTransaction"
          SET "authorizationCode" = ${authorization!.authorization_code!},
              "authorizationEmail" = NULLIF(${email}, ''),
              "cardLabel" = ${label}
          WHERE "id" = ${transaction.id} AND "autoRenew" = true
        `
          .affectedCount()
          .build(),
      );
      if (!saved.affectedRows) return { enabled: false, cardLabel: null };
      return { enabled: true, cardLabel: label };
    } catch (error) {
      this.logger.error("Could not record the auto-renew choice", error instanceof Error ? error.stack : undefined);
      return { enabled: false, cardLabel: null };
    }
  }

  /** Erases every saved card token of a member and switches auto-renew off. */
  private async forgetSavedCards(userId: number, exceptId = 0) {
    const affected = await db.runtime().execute(
      db.raw.sql`
        UPDATE "BillingTransaction"
        SET "autoRenew" = false, "authorizationCode" = NULL, "authorizationEmail" = NULL, "cardLabel" = NULL
        WHERE "userId" = ${userId} AND "id" <> ${exceptId}
          AND ("autoRenew" = true OR "authorizationCode" IS NOT NULL)
      `
        .affectedCount()
        .build(),
    );
    return affected.affectedRows;
  }

  /* =========================================================
     AUTOMATIC RENEWAL
  ========================================================= */

  /** The payment whose saved card renews this member's plan, or null when auto-renew is off. */
  async autoRenewSource(userId: number) {
    const rows = await db.orm.public.BillingTransaction.where({ userId, status: "paid", autoRenew: true }).all();
    const source = rows
      .filter((row) => row.authorizationCode && row.authorizationEmail && row.provider !== GRANT_PROVIDER && !row.planSlug.startsWith(TOP_UP_PLAN_PREFIX))
      .sort((first, second) => Date.parse(second.paidAt || second.createdAt) - Date.parse(first.paidAt || first.createdAt))[0];
    return source ?? null;
  }

  /** What the member's membership page shows. The card's token is never included. */
  async getAutoRenew(userId: number) {
    const [source, user] = await Promise.all([this.autoRenewSource(userId), db.orm.public.User.where({ id: userId }).first()]);
    if (!source || !user) return { enabled: false as const };

    const plan = await db.orm.public.SubscriptionPlan.where({ slug: source.planSlug }).first();
    const expires = Date.parse(user.subscriptionExpiresAt ?? "");
    return {
      enabled: true as const,
      planSlug: source.planSlug,
      planName: plan?.name ?? source.planSlug,
      cardLabel: source.cardLabel ?? "your saved card",
      // The price charged is the plan's price on the day of the charge.
      amountCents: plan?.priceCents ?? source.amountCents,
      currency: plan?.currency ?? source.currency,
      chargeOn: Number.isFinite(expires) ? new Date(expires - AUTO_RENEW_LEAD_MS).toISOString() : null,
      renewsOn: user.subscriptionExpiresAt,
    };
  }

  async cancelAutoRenew(userId: number) {
    const cleared = await this.forgetSavedCards(userId);
    return { enabled: false as const, changed: cleared > 0 };
  }

  /**
   * Charges the member's saved card for another period of their plan.
   * Returns how it went; never throws. A charge only counts once Paystack's
   * own record of it has been checked, exactly as for a checkout payment.
   */
  async renewWithSavedCard(userId: number): Promise<RenewalOutcome> {
    // Once the charge has been sent, a problem no longer means "not charged":
    // the entry stays pending and settleAwaitingRenewals finds out.
    let sent: { id: number; reference: string } | null = null;
    const awaiting = (reason: string): RenewalOutcome => ({ renewed: false, awaiting: true, reference: sent!.reference, reason });

    try {
      const source = await this.autoRenewSource(userId);
      if (!source) return { renewed: false, reason: "Auto-renew is off." };

      const plan = await db.orm.public.SubscriptionPlan.where({ slug: source.planSlug }).first();
      const months = monthsForCycle(plan?.billingCycle);
      if (!plan || !plan.active || plan.priceCents <= 0 || !months) {
        return { renewed: false, reason: "The plan is no longer on sale." };
      }

      const ours = `bnr-${userId}-${Date.now()}-${randomBytes(5).toString("hex")}`;
      const created = await db.orm.public.BillingTransaction.create({
        userId,
        planSlug: plan.slug,
        amountCents: plan.priceCents,
        currency: plan.currency.toUpperCase(),
        status: "pending",
        provider: "paystack",
        providerReference: ours,
        paidAt: null,
        periodMonths: months,
        autoRenew: true,
        note: RENEWAL_NOTE,
      });
      if (!created) return { renewed: false, reason: "The renewal could not be recorded." };

      let response: Response;
      sent = { id: created.id, reference: ours };
      try {
        response = await fetch(`${this.paystackBaseUrl}/transaction/charge_authorization`, {
          method: "POST",
          headers: { Authorization: `Bearer ${this.getSecretKey()}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            authorization_code: source.authorizationCode,
            email: source.authorizationEmail,
            amount: String(plan.priceCents),
            currency: plan.currency.toUpperCase(),
            reference: ours,
            metadata: JSON.stringify({ userId, planSlug: plan.slug, renewal: true }),
          }),
        });
      } catch {
        // The request may or may not have arrived.
        return awaiting("Could not reach Paystack.");
      }

      const payload = (await response.json().catch(() => null)) as PaystackChargeResponse | null;
      if (!payload || response.status >= 500) return awaiting("Paystack did not give a clear answer.");

      // Paystack may answer under its own reference. Ours follows it, so its
      // webhook and the check below both find this entry.
      const reference = payload.data?.reference || ours;
      if (reference !== ours) {
        await db.orm.public.BillingTransaction.where({ id: created.id }).update({ providerReference: reference });
        sent = { id: created.id, reference };
      }

      const status = payload.data?.status ?? "";

      if (payload.status && !payload.data?.paused && IN_FLIGHT_STATUSES.includes(status)) {
        return awaiting(`Paystack is still working on the charge (${status}).`);
      }

      if (!response.ok || !payload.status || payload.data?.paused || status !== "success") {
        // "paused": the bank wants the customer present. Nobody is, so this
        // attempt is over and the member is asked to renew by hand.
        const why = payload.data?.paused ? "The bank asked for the cardholder" : payload.data?.gateway_response || payload.message || status || "The charge was declined";
        await this.failPending(created.id, why);
        return { renewed: false, reason: why };
      }

      try {
        await this.verifyAndFulfill(reference, userId);
      } catch (error) {
        // Paystack said the card was charged, and checking its record failed.
        // That is not a declined card: the member must not be told to pay again.
        this.logger.warn(`Automatic renewal for member ${userId} was charged but is not confirmed yet: ${error instanceof Error ? error.message : error}`);
        return awaiting("The charge went through and is waiting to be confirmed.");
      }
      return { renewed: true, reference };
    } catch (error) {
      this.logger.error(`Automatic renewal failed for member ${userId}`, error instanceof Error ? error.stack : undefined);
      const reason = error instanceof Error ? error.message : "The renewal failed.";
      return sent ? awaiting(reason) : { renewed: false, reason };
    }
  }

  /**
   * Finds out what became of renewal charges that were sent and never clearly
   * answered. Paid ones are applied (with their receipt); ones Paystack says
   * failed, or that it still knows nothing about after AWAITING_LIMIT_MS, are
   * closed as failed. Returns the ones settled, so the member can be told.
   */
  async settleAwaitingRenewals(now = Date.now()) {
    const settled: Array<{ userId: number; outcome: "paid" | "failed" }> = [];
    const waiting = (await db.orm.public.BillingTransaction.where({ status: "pending", note: RENEWAL_NOTE }).all()).sort((first, second) => first.id - second.id);

    for (const entry of waiting) {
      const reference = entry.providerReference;
      if (!reference) continue;

      try {
        const verified = await this.verifyWithPaystack(reference).catch(() => null);

        if (verified?.status === "success") {
          await this.verifyAndFulfill(reference, entry.userId);
          settled.push({ userId: entry.userId, outcome: "paid" });
          continue;
        }

        const tooOld = now - Date.parse(entry.createdAt) > AWAITING_LIMIT_MS;
        const stillWorking = verified ? IN_FLIGHT_STATUSES.includes(verified.status ?? "") : true;
        if (stillWorking && !tooOld) continue;

        await this.failPending(entry.id, verified ? `Paystack reported ${verified.status || "no success"}` : "Paystack has no record of the charge");
        settled.push({ userId: entry.userId, outcome: "failed" });
      } catch (error) {
        this.logger.error(`Could not settle renewal ${entry.id}`, error instanceof Error ? error.stack : undefined);
      }
    }

    return settled;
  }

  /** Marks an attempt that did not go through. Never touches an entry that has since been paid. */
  private async failPending(id: number, why: string) {
    await db.runtime().execute(
      db.raw.sql`
        UPDATE "BillingTransaction"
        SET "status" = 'failed', "autoRenew" = false, "note" = ${`Automatic renewal failed: ${why}`.slice(0, 300)}
        WHERE "id" = ${id} AND "status" = 'pending'
      `
        .affectedCount()
        .build(),
    );
  }

  private async initializeWithPaystack(
    input: {
      email: string;
      amount: number;
      currency: string;
      reference: string;
      callbackUrl: string;
      metadata: Record<
        string,
        string | number
      >;
    },
  ) {
    const secretKey =
      this.getSecretKey();

    let response: Response;

    try {
      response =
        await fetch(
          `${this.paystackBaseUrl}/transaction/initialize`,
          {
            method:
              "POST",
            headers: {
              Authorization:
                `Bearer ${secretKey}`,
              "Content-Type":
                "application/json",
            },
            body:
              JSON.stringify({
                email:
                  input.email,
                amount:
                  String(
                    input.amount,
                  ),
                currency:
                  input.currency,
                reference:
                  input.reference,
                callback_url:
                  input.callbackUrl,
                metadata:
                  JSON.stringify(
                    input.metadata,
                  ),
              }),
          },
        );
    } catch {
      throw new BadGatewayException(
        "Could not connect to Paystack.",
      );
    }

    const payload =
      (await response
        .json()
        .catch(() => null)) as
        | PaystackInitializeResponse
        | null;

    if (
      !response.ok ||
      !payload?.status ||
      !payload.data
    ) {
      throw new BadGatewayException(
        payload?.message ||
          "Paystack could not initialize the payment.",
      );
    }

    return payload.data;
  }

  private async verifyWithPaystack(
    reference: string,
  ) {
    const secretKey =
      this.getSecretKey();

    let response: Response;

    try {
      response =
        await fetch(
          `${this.paystackBaseUrl}/transaction/verify/${encodeURIComponent(
            reference,
          )}`,
          {
            headers: {
              Authorization:
                `Bearer ${secretKey}`,
            },
          },
        );
    } catch {
      throw new BadGatewayException(
        "Could not connect to Paystack.",
      );
    }

    const payload =
      (await response
        .json()
        .catch(() => null)) as
        | PaystackVerifyResponse
        | null;

    if (
      !response.ok ||
      !payload?.status ||
      !payload.data
    ) {
      throw new BadGatewayException(
        payload?.message ||
          "Paystack could not verify the payment.",
      );
    }

    return payload.data;
  }

  private assertValidWebhookSignature(
    rawBody: Buffer,
    signature?: string,
  ) {
    const secretKey =
      this.getSecretKey();

    if (!signature) {
      throw new UnauthorizedException(
        "Missing Paystack signature.",
      );
    }

    const expected =
      createHmac(
        "sha512",
        secretKey,
      )
        .update(rawBody)
        .digest("hex");

    const expectedBuffer =
      Buffer.from(
        expected,
        "utf8",
      );

    const providedBuffer =
      Buffer.from(
        signature,
        "utf8",
      );

    if (
      expectedBuffer.length !==
        providedBuffer.length ||
      !timingSafeEqual(
        expectedBuffer,
        providedBuffer,
      )
    ) {
      throw new UnauthorizedException(
        "Invalid Paystack signature.",
      );
    }
  }

  private getSecretKey() {
    const secretKey =
      process.env
        .PAYSTACK_SECRET_KEY;

    if (!secretKey) {
      throw new ServiceUnavailableException(
        "Payments are not configured yet.",
      );
    }

    return secretKey;
  }
}
