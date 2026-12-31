import { Injectable, Logger } from "@nestjs/common";

import { EmailService } from "../email/email.service";
import { UserNotificationsService } from "../user-notifications/user-notifications.service";
import { readAccountSettings } from "../users/account-settings";

/*
 * What a member is told about their payments and their plan: by email and
 * in the notification bell.
 *
 * Nothing here may fail a payment. Every send is attempted, logged on
 * failure, and never thrown to the caller.
 *
 * Which messages respect the member's "Account alerts" choices:
 *  - Reminders that a plan is about to end, or has ended: yes.
 *  - A receipt, the notice before an automatic charge, and a failed automatic
 *    charge: always sent. They are records of money, not marketing.
 */

export type NoticeMember = { id: number; name: string; email: string; accountSettings?: string | null };

const site = () => (process.env.FRONTEND_URL || "https://businessnuggets.com.ng").replace(/\/+$/, "");

export function formatMoney(amountCents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency: currency || "NGN", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amountCents / 100);
  } catch {
    return `${currency} ${(amountCents / 100).toFixed(2)}`;
  }
}

/** "31 December 2027" */
export function formatDay(value: string | number | Date): string {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "Visa ending 4081", or a generic label when Paystack gave no details. */
export function cardLabel(authorization: { card_type?: string | null; brand?: string | null; last4?: string | null; bank?: string | null } | undefined): string {
  const brand = (authorization?.brand || authorization?.card_type || "").trim();
  const name = brand ? brand.charAt(0).toUpperCase() + brand.slice(1).toLowerCase() : "Card";
  return authorization?.last4 ? `${name} ending ${authorization.last4}` : "your saved card";
}

@Injectable()
export class PaymentNoticesService {
  private readonly logger = new Logger(PaymentNoticesService.name);

  constructor(
    private readonly email: EmailService,
    private readonly notifications: UserNotificationsService,
  ) {}

  readonly renewUrl = () => `${site()}/membership`;
  readonly manageUrl = () => `${site()}/membership#auto-renew`;

  private async attempt(what: string, send: () => Promise<unknown>) {
    try {
      await send();
    } catch (error) {
      this.logger.error(`Could not send ${what}`, error instanceof Error ? error.stack : undefined);
    }
  }

  private inApp(member: NoticeMember, title: string, message: string, href = "/membership") {
    return this.attempt(`in-app notice "${title}"`, () =>
      this.notifications.createNotification({ userId: member.id, type: "billing", title, message, href }),
    );
  }

  private alerts(member: NoticeMember) {
    return readAccountSettings(member.accountSettings).notifications.accountAlerts;
  }

  async receipt(member: NoticeMember, details: { item: string; amountCents: number; currency: string; reference: string; paidAt: string; outcome: string; autoRenewLine?: string }) {
    const amount = formatMoney(details.amountCents, details.currency);
    await this.attempt("receipt email", () =>
      this.email.sendPaymentReceiptEmail(member.email, {
        name: member.name, item: details.item, amount, reference: details.reference, paidOn: formatDay(details.paidAt), outcome: details.outcome, autoRenewLine: details.autoRenewLine,
      }),
    );
    await this.inApp(member, "Payment received", `${amount} for ${details.item}. ${details.outcome}`);
  }

  async reminder(member: NoticeMember, plan: { name: string; endsAt: string }, daysLeft: 7 | 1) {
    const alerts = this.alerts(member);
    const notice = { name: member.name, planName: plan.name, endsOn: formatDay(plan.endsAt), renewUrl: this.renewUrl() };
    if (alerts.email) await this.attempt("renewal reminder email", () => this.email.sendRenewalReminderEmail(member.email, notice, daysLeft));
    if (alerts.inApp) {
      await this.inApp(member, daysLeft === 1 ? "Your plan ends tomorrow" : "Your plan ends in 7 days", `Your ${plan.name} plan ends on ${notice.endsOn}. Renew to keep opening new Nuggets.`);
    }
  }

  async planEnded(member: NoticeMember, plan: { name: string; endsAt: string; graceEndsAt: string }) {
    const alerts = this.alerts(member);
    const notice = { name: member.name, planName: plan.name, endsOn: formatDay(plan.endsAt), graceEndsOn: formatDay(plan.graceEndsAt), renewUrl: this.renewUrl() };
    if (alerts.email) await this.attempt("plan-ended email", () => this.email.sendPlanEndedEmail(member.email, notice));
    if (alerts.inApp) {
      await this.inApp(member, "Your plan has ended", `Your ${plan.name} plan ended on ${notice.endsOn}. You can reread opened Nuggets until ${notice.graceEndsOn}. Renew to carry on.`);
    }
  }

  async autoRenewComing(member: NoticeMember, plan: { name: string; endsAt: string; amountCents: number; currency: string; cardLabel: string }) {
    const amount = formatMoney(plan.amountCents, plan.currency);
    const notice = { name: member.name, planName: plan.name, endsOn: formatDay(plan.endsAt), renewUrl: this.renewUrl(), amount, cardLabel: plan.cardLabel, manageUrl: this.manageUrl() };
    await this.attempt("auto-renew notice email", () => this.email.sendAutoRenewNoticeEmail(member.email, notice));
    await this.inApp(member, "Your plan renews soon", `Your ${plan.name} plan renews on ${notice.endsOn}. ${amount} will be charged to ${plan.cardLabel} the day before. You can turn this off.`, "/membership#auto-renew");
  }

  async autoRenewFailed(member: NoticeMember, plan: { name: string; endsAt: string; cardLabel: string }) {
    const notice = { name: member.name, planName: plan.name, endsOn: formatDay(plan.endsAt), renewUrl: this.renewUrl(), cardLabel: plan.cardLabel };
    await this.attempt("auto-renew failure email", () => this.email.sendAutoRenewFailedEmail(member.email, notice));
    await this.inApp(member, "Automatic renewal did not go through", `We could not charge ${plan.cardLabel}. You have not been charged. Your ${plan.name} plan ends on ${notice.endsOn}; renew to keep it.`);
  }
}
