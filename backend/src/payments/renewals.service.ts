import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import { db } from "../prisma/db";
import { GRACE_MS } from "../subscriptions/membership-periods";
import { PaymentNoticesService } from "./payment-notices.service";
import { AUTO_RENEW_LEAD_MS, PaymentsService } from "./payments.service";

/*
 * What happens as a paid plan approaches its end.
 *
 * A member who renews by hand is told three times: seven days before, the
 * day before, and on the day it ends (when the three-day grace starts).
 *
 * A member with automatic renewal is told once, seven days before, what
 * will be charged and to which card. The card is charged the day before the
 * plan ends. If that fails they are told at once and nothing is retried;
 * the plan then ends like any other.
 *
 * Each of these happens once per expiry date. The member's row records the
 * last stage reached ("<expiry>|<stage>"), and a stage is taken by an update
 * that only one server copy can win.
 */

const DAY = 24 * 60 * 60 * 1000;
/** A ceiling on one run: 500 pages of members. */
const MAX_PAGES = 500;

export type RenewalStage = "7d" | "1d" | "charge" | "ended";
const ORDER: RenewalStage[] = ["7d", "1d", "charge", "ended"];

/** The stage a member is at, or null when nothing is due. Pure: no database, no clock of its own. */
export function renewalStage(expiresAt: number, now: number, autoRenew: boolean): RenewalStage | null {
  if (!Number.isFinite(expiresAt)) return null;
  if (now >= expiresAt + GRACE_MS) return null;
  if (now >= expiresAt) return "ended";
  if (expiresAt - now <= AUTO_RENEW_LEAD_MS) return autoRenew ? "charge" : "1d";
  if (expiresAt - now <= 7 * DAY) return "7d";
  return null;
}

/** Whether `stage` still has to happen for this expiry, given the last stage recorded. */
export function stageIsNew(recorded: string | null | undefined, expiresAtIso: string, stage: RenewalStage): boolean {
  const [expiry, last] = (recorded ?? "").split("|");
  if (expiry !== expiresAtIso) return true;
  return ORDER.indexOf(stage) > ORDER.indexOf(last as RenewalStage);
}

@Injectable()
export class RenewalsService {
  private readonly logger = new Logger(RenewalsService.name);

  constructor(
    private readonly payments: PaymentsService,
    private readonly notices: PaymentNoticesService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async handleDueRenewals() {
    await this.processDueRenewals().catch((error) =>
      this.logger.error("Could not process renewals", error instanceof Error ? error.stack : undefined),
    );
  }

  /**
   * Sends the notices and makes the automatic charges that are due. Returns
   * how many members were acted on. Every member in the window is looked at,
   * `pageSize` at a time.
   */
  async processDueRenewals(now = Date.now(), pageSize = 200) {
    await this.settleAwaiting(now);

    const horizon = new Date(now + 7 * DAY).toISOString();
    const earliest = new Date(now - GRACE_MS).toISOString();
    let acted = 0;
    let after = 0;

    // By id, so a member who was just handled (and whose dates may have
    // moved) can neither be read twice nor push another member off the page.
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const members = await db.runtime().query(
        db.raw.sql`
          SELECT "id", "name", "email", "accountSettings", "subscriptionPlan", "subscriptionExpiresAt", "renewalNoticeKey"
          FROM "User"
          WHERE "accountStatus" = 'active'
            AND "subscriptionStatus" IN ('active', 'grace')
            AND "subscriptionExpiresAt" <= ${horizon}::timestamptz
            AND "subscriptionExpiresAt" > ${earliest}::timestamptz
            AND "id" > ${after}::int
          ORDER BY "id"
          LIMIT ${pageSize}::int
        `
          .returnsRow({
            id: "pg/int4@1",
            name: "pg/text@1",
            email: "pg/text@1",
            accountSettings: "pg/text@1",
            subscriptionPlan: "pg/text@1",
            subscriptionExpiresAt: "pg/timestamptz-string@1",
            renewalNoticeKey: "pg/text@1",
          })
          .build(),
      );

      for (const member of members) {
        after = member.id;
        try {
          const expires = Date.parse(member.subscriptionExpiresAt);
          const expiresIso = new Date(expires).toISOString();
          const source = await this.payments.autoRenewSource(member.id);
          const stage = renewalStage(expires, now, Boolean(source));

          if (!stage || !stageIsNew(member.renewalNoticeKey, expiresIso, stage)) continue;
          if (!(await this.claim(member.id, member.renewalNoticeKey, `${expiresIso}|${stage}`))) continue;

          acted += 1;
          await this.act(stage, member, expiresIso, source);
        } catch (error) {
          this.logger.error(`Could not process renewal for member ${member.id}`, error instanceof Error ? error.stack : undefined);
        }
      }

      if (members.length < pageSize) break;
    }

    return acted;
  }

  /**
   * Renewal charges that were sent and never clearly answered. A member is
   * told the renewal failed only once that is known; one that turns out paid
   * gets its receipt like any other payment.
   */
  private async settleAwaiting(now: number) {
    try {
      for (const settled of await this.payments.settleAwaitingRenewals(now)) {
        if (settled.outcome !== "failed") continue;
        const member = await db.orm.public.User.where({ id: settled.userId }).first();
        if (!member?.subscriptionExpiresAt) continue;
        const source = await this.payments.autoRenewSource(member.id);
        const plan = await db.orm.public.SubscriptionPlan.where({ slug: source?.planSlug ?? member.subscriptionPlan }).first();
        await this.notices.autoRenewFailed(member, {
          name: plan?.name ?? "paid",
          endsAt: new Date(Date.parse(member.subscriptionExpiresAt)).toISOString(),
          cardLabel: source?.cardLabel ?? "your saved card",
        });
      }
    } catch (error) {
      this.logger.error("Could not settle renewals awaiting an answer", error instanceof Error ? error.stack : undefined);
    }
  }

  /** Takes the stage for this member. Only one caller wins, however many try at once. */
  private async claim(userId: number, recorded: string | null, key: string) {
    const taken = await db.runtime().execute(
      db.raw.sql`
        UPDATE "User" SET "renewalNoticeKey" = ${key}
        WHERE "id" = ${userId} AND COALESCE("renewalNoticeKey", '') = ${recorded ?? ""}
      `
        .affectedCount()
        .build(),
    );
    return taken.affectedRows === 1;
  }

  private async act(
    stage: RenewalStage,
    member: { id: number; name: string; email: string; accountSettings: string | null; subscriptionPlan: string },
    expiresIso: string,
    source: Awaited<ReturnType<PaymentsService["autoRenewSource"]>>,
  ) {
    const planSlug = source?.planSlug ?? member.subscriptionPlan;
    const plan = await db.orm.public.SubscriptionPlan.where({ slug: planSlug }).first();
    const planName = plan?.name ?? "paid";

    if (stage === "ended") {
      return this.notices.planEnded(member, { name: planName, endsAt: expiresIso, graceEndsAt: new Date(Date.parse(expiresIso) + GRACE_MS).toISOString() });
    }

    if (stage === "7d" && source) {
      return this.notices.autoRenewComing(member, {
        name: planName,
        endsAt: expiresIso,
        amountCents: plan?.priceCents ?? source.amountCents,
        currency: plan?.currency ?? source.currency,
        cardLabel: source.cardLabel ?? "your saved card",
      });
    }

    if (stage === "charge") {
      const result = await this.payments.renewWithSavedCard(member.id);
      // A successful charge sends its own receipt. Only a failure needs saying here.
      if (!result.renewed && result.awaiting) {
        // Sent, and not clearly answered. The member is told nothing until it
        // is known (settleAwaiting, on a later run), so nobody is told "you
        // have not been charged" about a charge that went through.
        this.logger.warn(`Automatic renewal for member ${member.id} is awaiting an answer: ${result.reason}`);
        return;
      }
      if (!result.renewed) {
        this.logger.warn(`Automatic renewal did not go through for member ${member.id}: ${result.reason}`);
        await this.notices.autoRenewFailed(member, { name: planName, endsAt: expiresIso, cardLabel: source?.cardLabel ?? "your saved card" });
      }
      return;
    }

    return this.notices.reminder(member, { name: planName, endsAt: expiresIso }, stage === "1d" ? 1 : 7);
  }
}
