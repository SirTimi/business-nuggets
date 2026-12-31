/*
 * Receipts, renewal notices and automatic renewal against a real Postgres
 * database. Paystack is a stand-in for fetch; email is a recorder.
 * Runs only when NUGGET_LIST_DB_TESTS=1 (see nuggets/nugget-list.query.db.spec.ts).
 */
import { db } from "../prisma/db";
import { MembershipService } from "../subscriptions/membership.service";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { TopUpsService } from "../topups/topups.service";
import { UserNotificationsService } from "../user-notifications/user-notifications.service";
import { PaymentNoticesService } from "./payment-notices.service";
import { PaymentsService } from "./payments.service";
import { RenewalsService } from "./renewals.service";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "renewal-test-";
const DAY = 24 * 3600_000;
const HOUR = 3600_000;
const orm = db.orm.public;

/** Every email "sent", in order. */
const sent: { kind: string; to: string; details: any }[] = [];
const email = new Proxy({}, { get: (_target, kind: string) => async (to: string, details: unknown) => { sent.push({ kind, to, details }); } }) as any;

const topups = new TopUpsService();
const membership = new MembershipService(topups);
const notices = new PaymentNoticesService(email, new UserNotificationsService());
const payments = new PaymentsService(new SubscriptionsService(), topups, membership, notices);
const renewals = new RenewalsService(payments, notices);

/** What the stand-in Paystack says about each reference, and how it treats saved-card charges. */
const paystack = new Map<string, Record<string, unknown>>();
const charges: Record<string, unknown>[] = [];
let chargeMode: "success" | "declined" | "paused" | "offline" | "unconfirmed" | "processing" = "success";
/** Charges Paystack made but will not confirm yet (chargeMode "unconfirmed" or "processing"), by reference. */
const held = new Map<string, Record<string, unknown>>();
/** Runs just before the stand-in answers a verify request. */
let beforeVerify: ((reference: string) => Promise<void>) | null = null;
let chargeCount = 0;
const CARD = { authorization_code: "AUTH_test_secret_token", reusable: true, channel: "card", last4: "4081", brand: "visa", bank: "TEST BANK" };

const run = (statement: any) => db.runtime().execute(statement);
const row = async (userId: number) => (await orm.User.where({ id: userId }).first())!;
const entries = async (userId: number) => (await orm.BillingTransaction.where({ userId }).all()).sort((a, b) => a.id - b.id);
// In the order they were created: a query without an ORDER BY promises none.
const inApp = async (userId: number) => (await orm.UserNotification.where({ userId }).all()).sort((a, b) => a.id - b.id).map((item) => item.title);
const emailsTo = (address: string) => sent.filter((item) => item.to === address).map((item) => item.kind);

async function member(key: string) {
  return (await orm.User.create({ name: `Member ${key}`, email: `${PREFIX}${key}@example.com`, passwordHash: "x" }))!;
}

/** Checkout and confirmation, as a member would do it. */
async function buy(userId: number, planSlug: string, options: { autoRenew?: boolean; card?: Record<string, unknown> | null } = {}) {
  const started = await payments.initializePayment(userId, planSlug, options.autoRenew === true);
  const entry = (await orm.BillingTransaction.where({ providerReference: started.reference }).first())!;
  const user = await row(userId);
  paystack.set(started.reference, {
    status: "success", amount: entry.amountCents, currency: entry.currency, paid_at: new Date().toISOString(),
    authorization: options.card === undefined ? CARD : options.card, customer: { email: user.email },
  });
  return { reference: started.reference, result: (await payments.verifyPaymentForUser(userId, started.reference)) as any };
}

/**
 * The moment `beforeEnd` before a member's paid time ends (negative: after it).
 * The renewals check is run "at" that moment instead of moving payments about,
 * so the tests do not depend on today's date or the length of this month.
 */
async function momentBeforeEnd(userId: number, beforeEnd: number) {
  return Date.parse((await row(userId)).subscriptionExpiresAt!) - beforeEnd;
}

async function clearMembers() {
  for (const user of (await orm.User.all()).filter((item) => item.email.startsWith(PREFIX))) {
    for (const entry of await orm.BillingTransaction.where({ userId: user.id }).all()) await orm.BillingTransaction.where({ id: entry.id }).delete();
    for (const note of await orm.UserNotification.where({ userId: user.id }).all()) await orm.UserNotification.where({ id: note.id }).delete();
    await orm.User.where({ id: user.id }).delete();
  }
}

async function clear() {
  await clearMembers();
  for (const plan of (await orm.SubscriptionPlan.all()).filter((item) => item.slug.startsWith(PREFIX))) await orm.SubscriptionPlan.where({ id: plan.id }).delete();
}

suite("receipts, renewal notices and automatic renewal (real database)", () => {
  const MONTHLY = `${PREFIX}monthly`;
  const realFetch = global.fetch;
  const secretBefore = process.env.PAYSTACK_SECRET_KEY;

  beforeAll(async () => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_renewals_spec";
    await clear();
    await orm.SubscriptionPlan.create({ slug: MONTHLY, name: "Premium Monthly", priceCents: 500000, currency: "NGN", billingCycle: "monthly", features: [], active: true, displayOrder: 60 });

    global.fetch = (async (url: string, init?: { body?: string }) => {
      const answer = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;
      const address = String(url);

      if (address.endsWith("/transaction/initialize")) {
        const reference = JSON.parse(init!.body!).reference;
        return answer({ status: true, data: { authorization_url: `https://checkout.example/${reference}`, access_code: "code", reference } });
      }

      if (address.endsWith("/transaction/charge_authorization")) {
        const request = JSON.parse(init!.body!);
        charges.push(request);
        chargeCount += 1;
        if (chargeMode === "offline") throw new Error("network down");
        // Paystack answers under its own reference, not the one we sent.
        const reference = `PSK-${chargeCount}-${Date.now()}`;
        if (chargeMode === "paused") return answer({ status: true, message: "Please, redirect your customer", data: { paused: true, authorization_url: "https://checkout.example/resume", reference } });
        if (chargeMode === "declined") return answer({ status: true, message: "Charge attempted", data: { status: "failed", reference, gateway_response: "Declined" } });
        const record = { status: "success", amount: Number(request.amount), currency: request.currency, paid_at: new Date().toISOString(), authorization: CARD, customer: { email: request.email } };
        if (chargeMode === "processing") {
          held.set(reference, record);
          paystack.set(reference, { ...record, status: "processing" });
          return answer({ status: true, message: "Charge attempted", data: { status: "processing", reference } });
        }
        if (chargeMode === "unconfirmed") {
          // Charged, but the record cannot be read back yet.
          held.set(reference, record);
          return answer({ status: true, message: "Charge attempted", data: { status: "success", reference, amount: Number(request.amount), currency: request.currency } });
        }
        paystack.set(reference, record);
        return answer({ status: true, message: "Charge attempted", data: { status: "success", reference, amount: Number(request.amount), currency: request.currency } });
      }

      const reference = decodeURIComponent(address.split("/transaction/verify/")[1] ?? "");
      if (beforeVerify) await beforeVerify(reference);
      const known = paystack.get(reference);
      return answer(known ? { status: true, data: { reference, ...known } } : { status: false, message: "Transaction reference not found" });
    }) as typeof fetch;
  });

  // Each test starts with no members of its own left over: the check looks at every member who is due.
  beforeEach(async () => { await clearMembers(); sent.length = 0; charges.length = 0; chargeMode = "success"; held.clear(); beforeVerify = null; });

  afterAll(async () => {
    global.fetch = realFetch;
    if (secretBefore === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = secretBefore;
    await clear();
  });

  it("one receipt per payment, however many times it is confirmed at once", async () => {
    const user = await member("receipt");
    const started = await payments.initializePayment(user.id, MONTHLY);
    paystack.set(started.reference, { status: "success", amount: 500000, currency: "NGN", paid_at: "2027-01-05T10:00:00Z" });

    // The callback page, a reload of it, and Paystack's webhook, all together.
    await Promise.all(Array.from({ length: 6 }, () => payments.verifyPaymentForUser(user.id, started.reference)));

    const receipts = sent.filter((item) => item.kind === "sendPaymentReceiptEmail");
    expect(receipts).toHaveLength(1);
    expect(receipts[0].to).toBe(user.email);
    expect(receipts[0].details).toMatchObject({ name: "Member receipt", item: "Premium Monthly (1 month)", reference: started.reference, paidOn: "5 January 2027" });
    expect(receipts[0].details.amount).toMatch(/5,000/);
    expect(receipts[0].details.outcome).toMatch(/runs until 5 February 2027/);
    expect(await inApp(user.id)).toEqual(["Payment received"]);
    // And the membership was applied once, not six times.
    expect(new Date((await row(user.id)).subscriptionExpiresAt!).toISOString()).toBe("2027-02-05T10:00:00.000Z");
  });

  it("a refunded payment cannot be confirmed back to paid", async () => {
    const user = await member("refunded");
    const { reference } = await buy(user.id, MONTHLY);
    const entry = (await orm.BillingTransaction.where({ providerReference: reference }).first())!;
    await membership.withdraw(entry.id, "refunded", "Test");

    await expect(payments.verifyPaymentForUser(user.id, reference)).rejects.toMatchObject({ status: 400 });
    expect((await orm.BillingTransaction.where({ id: entry.id }).first())!.status).toBe("refunded");
    expect(await row(user.id)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free" });
  });

  it("auto-renew is saved only when ticked and the card can be charged again; the token never leaves the server", async () => {
    const user = await member("choice");

    // Not ticked: nothing is kept, although the card could have been.
    expect((await buy(user.id, MONTHLY)).result.autoRenew).toEqual({ requested: false, enabled: false, cardLabel: null });
    expect(await payments.getAutoRenew(user.id)).toEqual({ enabled: false });
    expect((await entries(user.id)).every((entry) => entry.authorizationCode === null)).toBe(true);

    // Ticked, but paid by bank transfer: it cannot be charged again, and the receipt says so.
    sent.length = 0;
    expect((await buy(user.id, MONTHLY, { autoRenew: true, card: { channel: "bank_transfer", reusable: false } })).result.autoRenew).toEqual({ requested: true, enabled: false, cardLabel: null });
    expect(sent[0].details.autoRenewLine).toMatch(/could not be set up/);

    // Ticked, with a card.
    sent.length = 0;
    const withCard = await buy(user.id, MONTHLY, { autoRenew: true });
    expect(withCard.result.autoRenew).toEqual({ requested: true, enabled: true, cardLabel: "Visa ending 4081" });
    // A second confirmation of the same payment (the webhook after the callback) reports the same.
    expect(((await payments.verifyPaymentForUser(user.id, withCard.reference)) as any).autoRenew).toEqual(withCard.result.autoRenew);
    expect(sent[0].details.autoRenewLine).toMatch(/Automatic renewal is on: Visa ending 4081/);

    const shown = await payments.getAutoRenew(user.id);
    expect(shown).toMatchObject({ enabled: true, planName: "Premium Monthly", cardLabel: "Visa ending 4081", amountCents: 500000, currency: "NGN" });
    expect(JSON.stringify(shown)).not.toContain("AUTH_");
    expect(JSON.stringify(withCard.result)).not.toContain("AUTH_");
    // Nor does the admin's payments list carry it.
    expect(JSON.stringify(await new SubscriptionsService().getOverview())).not.toContain("AUTH_test_secret_token");

    // A later payment without the tick is the member's latest choice: the token is erased.
    await buy(user.id, MONTHLY);
    expect(await payments.getAutoRenew(user.id)).toEqual({ enabled: false });
    expect((await entries(user.id)).every((entry) => entry.authorizationCode === null && entry.autoRenew === false)).toBe(true);
  });

  it("turning auto-renew off erases the saved card", async () => {
    const user = await member("cancel");
    await buy(user.id, MONTHLY, { autoRenew: true });
    expect(await payments.cancelAutoRenew(user.id)).toEqual({ enabled: false, changed: true });
    expect(await payments.getAutoRenew(user.id)).toEqual({ enabled: false });
    expect((await entries(user.id)).every((entry) => entry.authorizationCode === null && entry.authorizationEmail === null && entry.cardLabel === null)).toBe(true);
    expect(await payments.cancelAutoRenew(user.id)).toEqual({ enabled: false, changed: false });
    // Their membership is untouched.
    expect((await row(user.id)).subscriptionStatus).toBe("active");
  });

  it("a member who renews by hand is reminded 7 days before, the day before, and when the plan ends: once each", async () => {
    const user = await member("manual");
    await buy(user.id, MONTHLY);
    sent.length = 0;

    // Three weeks left: nothing.
    const moment1 = await momentBeforeEnd(user.id, 21 * DAY);
    await renewals.processDueRenewals(moment1);
    expect(emailsTo(user.email)).toEqual([]);

    const moment2 = await momentBeforeEnd(user.id, 6 * DAY);
    await renewals.processDueRenewals(moment2);
    await renewals.processDueRenewals(moment2);
    expect(emailsTo(user.email)).toEqual(["sendRenewalReminderEmail"]);
    expect(sent[0].details).toMatchObject({ planName: "Premium Monthly", renewUrl: expect.stringContaining("/membership") });

    const moment3 = await momentBeforeEnd(user.id, 20 * HOUR);
    await renewals.processDueRenewals(moment3);
    await renewals.processDueRenewals(moment3);
    expect(emailsTo(user.email)).toEqual(["sendRenewalReminderEmail", "sendRenewalReminderEmail"]);
    // No card was charged for a member who did not ask for it.
    expect(charges).toHaveLength(0);

    const moment4 = await momentBeforeEnd(user.id, -2 * HOUR);
    await renewals.processDueRenewals(moment4);
    await renewals.processDueRenewals(moment4);
    expect(emailsTo(user.email)).toEqual(["sendRenewalReminderEmail", "sendRenewalReminderEmail", "sendPlanEndedEmail"]);
    expect((await inApp(user.id)).slice(-3)).toEqual(["Your plan ends in 7 days", "Your plan ends tomorrow", "Your plan has ended"]);
  });

  it("reminders follow the member's Account alerts choices", async () => {
    const user = await member("quiet");
    await buy(user.id, MONTHLY);
    await orm.User.where({ id: user.id }).update({ accountSettings: JSON.stringify({ notifications: { accountAlerts: { email: false, inApp: true } } }) });
    sent.length = 0;
    const moment5 = await momentBeforeEnd(user.id, 6 * DAY);
    await renewals.processDueRenewals(moment5);
    expect(emailsTo(user.email)).toEqual([]);
    expect(await inApp(user.id)).toContain("Your plan ends in 7 days");
  });

  it("automatic renewal: told 7 days before, charged the day before, extended by a month, with a receipt", async () => {
    const user = await member("auto");
    await buy(user.id, MONTHLY, { autoRenew: true });
    sent.length = 0;

    const moment6 = await momentBeforeEnd(user.id, 6 * DAY);
    await renewals.processDueRenewals(moment6);
    expect(emailsTo(user.email)).toEqual(["sendAutoRenewNoticeEmail"]);
    expect(sent[0].details).toMatchObject({ planName: "Premium Monthly", cardLabel: "Visa ending 4081", manageUrl: expect.stringContaining("/membership#auto-renew") });
    expect(sent[0].details.amount).toMatch(/5,000/);
    expect(charges).toHaveLength(0);

    const endedBefore = Date.parse((await row(user.id)).subscriptionExpiresAt!);
    const moment7 = await momentBeforeEnd(user.id, 20 * HOUR);
    // Five server copies run the check in the same minute.
    await Promise.all(Array.from({ length: 5 }, () => renewals.processDueRenewals(moment7)));

    // One charge, with the saved token, the email it belongs to, and the plan's price.
    expect(charges).toHaveLength(1);
    expect(charges[0]).toMatchObject({ authorization_code: "AUTH_test_secret_token", email: user.email, amount: "500000", currency: "NGN" });

    const after = await row(user.id);
    expect(after.subscriptionStatus).toBe("active");
    // The plan now ends one calendar month later than it did.
    const gained = Math.round((Date.parse(after.subscriptionExpiresAt!) - endedBefore) / DAY);
    expect([28, 29, 30, 31]).toContain(gained);

    const list = await entries(user.id);
    const renewal = list[list.length - 1];
    // The entry follows Paystack's own reference, so its webhook would find it too.
    expect(renewal).toMatchObject({ status: "paid", autoRenew: true, periodMonths: 1, note: "Automatic renewal", authorizationCode: "AUTH_test_secret_token" });
    expect(renewal.providerReference).toMatch(/^PSK-/);
    expect(emailsTo(user.email)).toEqual(["sendAutoRenewNoticeEmail", "sendPaymentReceiptEmail"]);
    // Only one entry holds the token.
    expect(list.filter((entry) => entry.authorizationCode).length).toBe(1);

    // The webhook for that charge arriving afterwards changes nothing and sends no second receipt.
    await payments.verifyPaymentForUser(user.id, renewal.providerReference!);
    expect((await row(user.id)).subscriptionExpiresAt).toBe(after.subscriptionExpiresAt);
    expect(emailsTo(user.email).filter((kind) => kind === "sendPaymentReceiptEmail")).toHaveLength(1);
  });

  it.each([
    ["the card is declined", "declined"],
    ["the bank asks for the cardholder", "paused"],
  ] as const)("when %s: nothing is extended, the member is told once, and the card is not tried again", async (_name, mode) => {
    const user = await member(`fail-${mode}`);
    await buy(user.id, MONTHLY, { autoRenew: true });
    sent.length = 0;
    const moment8 = await momentBeforeEnd(user.id, 20 * HOUR);
    const before = (await row(user.id)).subscriptionExpiresAt;

    chargeMode = mode;
    await renewals.processDueRenewals(moment8);
    await renewals.processDueRenewals(moment8);
    chargeMode = "success";
    await renewals.processDueRenewals(moment8);

    expect(charges).toHaveLength(1);
    expect((await row(user.id)).subscriptionExpiresAt).toBe(before);
    expect(emailsTo(user.email)).toEqual(["sendAutoRenewFailedEmail"]);
    const list = await entries(user.id);
    expect(list[list.length - 1]).toMatchObject({ status: "failed", note: expect.stringContaining("Automatic renewal failed") });

    // The plan then ends like any other, with the plan-ended notice.
    const moment9 = await momentBeforeEnd(user.id, -2 * HOUR);
    await renewals.processDueRenewals(moment9);
    expect(emailsTo(user.email)).toEqual(["sendAutoRenewFailedEmail", "sendPlanEndedEmail"]);
    expect(charges).toHaveLength(1);
  });

  it("a charge that went through but could not be confirmed is not reported as declined, and is confirmed later", async () => {
    const user = await member("unconfirmed");
    await buy(user.id, MONTHLY, { autoRenew: true });
    sent.length = 0;
    const endedBefore = Date.parse((await row(user.id)).subscriptionExpiresAt!);
    const moment = await momentBeforeEnd(user.id, 20 * HOUR);

    chargeMode = "unconfirmed";
    await renewals.processDueRenewals(moment);
    chargeMode = "success";

    // Charged once. Nobody is told "you have not been charged"; the entry waits.
    expect(charges).toHaveLength(1);
    expect(emailsTo(user.email)).toEqual([]);
    let list = await entries(user.id);
    expect(list[list.length - 1]).toMatchObject({ status: "pending", note: "Automatic renewal" });
    expect(list[list.length - 1].providerReference).toMatch(/^PSK-/);
    await orm.BillingTransaction.where({ id: list[list.length - 1].id }).update({ createdAt: new Date(moment).toISOString() });

    // Ten minutes on, still no record to read: nothing changes, and the card is not charged again.
    await renewals.processDueRenewals(moment + 10 * 60_000);
    expect(charges).toHaveLength(1);
    expect(emailsTo(user.email)).toEqual([]);

    // Paystack's record becomes readable: the renewal is applied, with its receipt.
    for (const [reference, record] of held) paystack.set(reference, record);
    await renewals.processDueRenewals(moment + 20 * 60_000);

    list = await entries(user.id);
    expect(list[list.length - 1]).toMatchObject({ status: "paid", autoRenew: true, authorizationCode: "AUTH_test_secret_token" });
    expect(Date.parse((await row(user.id)).subscriptionExpiresAt!)).toBeGreaterThan(endedBefore + 27 * DAY);
    expect(emailsTo(user.email)).toEqual(["sendPaymentReceiptEmail"]);
    expect(charges).toHaveLength(1);
  });

  it("a charge Paystack is still working on waits; if Paystack then says it failed, the member is told once", async () => {
    const user = await member("processing");
    await buy(user.id, MONTHLY, { autoRenew: true });
    sent.length = 0;
    const before = (await row(user.id)).subscriptionExpiresAt;
    const moment = await momentBeforeEnd(user.id, 20 * HOUR);

    chargeMode = "processing";
    await renewals.processDueRenewals(moment);
    chargeMode = "success";
    const pending = (await entries(user.id)).pop()!;
    expect(pending).toMatchObject({ status: "pending" });
    await orm.BillingTransaction.where({ id: pending.id }).update({ createdAt: new Date(moment).toISOString() });
    await renewals.processDueRenewals(moment + 10 * 60_000);
    expect(emailsTo(user.email)).toEqual([]);

    paystack.set(pending.providerReference!, { ...held.get(pending.providerReference!)!, status: "failed" });
    await renewals.processDueRenewals(moment + 20 * 60_000);
    await renewals.processDueRenewals(moment + 30 * 60_000);

    expect((await entries(user.id)).pop()).toMatchObject({ status: "failed", autoRenew: false });
    expect(emailsTo(user.email)).toEqual(["sendAutoRenewFailedEmail"]);
    expect((await row(user.id)).subscriptionExpiresAt).toBe(before);
    expect(charges).toHaveLength(1);
  });

  it("when Paystack cannot be reached for the charge: no word until it is known, then closed as failed after six hours", async () => {
    const user = await member("offline");
    await buy(user.id, MONTHLY, { autoRenew: true });
    sent.length = 0;
    const before = (await row(user.id)).subscriptionExpiresAt;
    const moment = await momentBeforeEnd(user.id, 20 * HOUR);

    chargeMode = "offline";
    await renewals.processDueRenewals(moment);
    chargeMode = "success";
    const pending = (await entries(user.id)).pop()!;
    // It waits under the reference we sent, which is what Paystack would know it by.
    expect(pending).toMatchObject({ status: "pending" });
    expect(pending.providerReference).toMatch(/^bnr-/);
    await orm.BillingTransaction.where({ id: pending.id }).update({ createdAt: new Date(moment).toISOString() });

    await renewals.processDueRenewals(moment + HOUR);
    expect(emailsTo(user.email)).toEqual([]);
    expect((await entries(user.id)).pop()).toMatchObject({ status: "pending" });

    // Paystack still has no record of it seven hours later.
    await renewals.processDueRenewals(moment + 7 * HOUR);
    await renewals.processDueRenewals(moment + 8 * HOUR);
    expect((await entries(user.id)).pop()).toMatchObject({ status: "failed", note: expect.stringContaining("no record") });
    expect(emailsTo(user.email)).toEqual(["sendAutoRenewFailedEmail"]);
    expect((await row(user.id)).subscriptionExpiresAt).toBe(before);
    expect(charges).toHaveLength(1);
  });

  it("turning auto-renew off while the payment is being confirmed keeps it off", async () => {
    const user = await member("crossing");
    const started = await payments.initializePayment(user.id, MONTHLY, true);
    paystack.set(started.reference, { status: "success", amount: 500000, currency: "NGN", paid_at: new Date().toISOString(), authorization: CARD, customer: { email: user.email } });

    // The member turns it off after the confirmation has read the payment and
    // while Paystack is being asked.
    let crossed = false;
    beforeVerify = async (reference) => {
      if (reference !== started.reference || crossed) return;
      crossed = true;
      expect(await payments.cancelAutoRenew(user.id)).toMatchObject({ enabled: false, changed: true });
    };
    const result = (await payments.verifyPaymentForUser(user.id, started.reference)) as any;
    beforeVerify = null;

    expect(crossed).toBe(true);
    expect(result.autoRenew).toMatchObject({ enabled: false, cardLabel: null });
    expect((await entries(user.id))[0]).toMatchObject({ status: "paid", autoRenew: false, authorizationCode: null, authorizationEmail: null, cardLabel: null });
    expect(await payments.getAutoRenew(user.id)).toEqual({ enabled: false });
    // The payment itself still counts.
    expect((await row(user.id)).subscriptionStatus).toBe("active");
  });

  it("every member who is due is reached, however many there are", async () => {
    const users = [];
    for (let index = 0; index < 7; index += 1) {
      const user = await member(`many-${index}`);
      await buy(user.id, MONTHLY);
      users.push(user);
    }
    sent.length = 0;
    const moment = await momentBeforeEnd(users[0].id, 6 * DAY);

    // Three at a time. The first members stay in the window after their reminder.
    await renewals.processDueRenewals(moment, 3);
    for (const user of users) expect(emailsTo(user.email)).toEqual(["sendRenewalReminderEmail"]);

    await renewals.processDueRenewals(moment, 3);
    for (const user of users) expect(emailsTo(user.email)).toEqual(["sendRenewalReminderEmail"]);
  });

  it("a plan taken off sale is not charged", async () => {
    const user = await member("offsale");
    await buy(user.id, MONTHLY, { autoRenew: true });
    const plan = (await orm.SubscriptionPlan.where({ slug: MONTHLY }).first())!;
    await orm.SubscriptionPlan.where({ id: plan.id }).update({ active: false });
    sent.length = 0;
    const moment10 = await momentBeforeEnd(user.id, 20 * HOUR);
    await renewals.processDueRenewals(moment10);
    await orm.SubscriptionPlan.where({ id: plan.id }).update({ active: true });

    expect(charges).toHaveLength(0);
    expect(emailsTo(user.email)).toEqual(["sendAutoRenewFailedEmail"]);
  });

  it("a suspended member gets no notices and no charge", async () => {
    const user = await member("suspended");
    await buy(user.id, MONTHLY, { autoRenew: true });
    await orm.User.where({ id: user.id }).update({ accountStatus: "suspended" });
    sent.length = 0;
    const moment11 = await momentBeforeEnd(user.id, 20 * HOUR);
    await renewals.processDueRenewals(moment11);
    expect(emailsTo(user.email)).toEqual([]);
    expect(charges).toHaveLength(0);
  });
});
