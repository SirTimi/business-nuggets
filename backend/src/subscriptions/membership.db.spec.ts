/*
 * Memberships against a real Postgres database: payments, stacking, expiry,
 * grants and refunds. Paystack itself is replaced by a stand-in for fetch.
 * Runs only when NUGGET_LIST_DB_TESTS=1 (see nuggets/nugget-list.query.db.spec.ts).
 */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PaymentsService } from "../payments/payments.service";
import { NuggetsService } from "../nuggets/nuggets.service";
import { db } from "../prisma/db";
import { TopUpsService } from "../topups/topups.service";
import { GRANT_PROVIDER, MembershipService } from "./membership.service";
import { SubscriptionsService } from "./subscriptions.service";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "member-test-";
const DAY = 24 * 3600_000;
const SECRET = "sk_test_membership_spec";
const orm = db.orm.public;

const topups = new TopUpsService();
const membership = new MembershipService(topups);
// Receipts and notices are covered by payments/renewals.db.spec.ts; here they go nowhere.
const silent = new Proxy({}, { get: () => async () => undefined }) as any;
const payments = new PaymentsService(new SubscriptionsService(), topups, membership, silent);

/** What the stand-in Paystack will say about each reference when asked to verify it. */
const paystack = new Map<string, { status: string; amount: number; currency: string; paid_at: string }>();

const run = (statement: any) => db.runtime().execute(statement);
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();
const daysFromNow = (value: string | null) => Math.round((Date.parse(value ?? "") - Date.now()) / DAY);

async function member(key: string) {
  return (await orm.User.create({ name: `Member ${key}`, email: `${PREFIX}${key}@example.com`, passwordHash: "x" }))!.id;
}
const row = async (userId: number) => (await orm.User.where({ id: userId }).first())!;

/** A payment that Paystack already confirmed, some days ago. */
async function paid(userId: number, planSlug: string, daysAgo: number, extra: Record<string, unknown> = {}) {
  return (await orm.BillingTransaction.create({
    userId, planSlug, amountCents: 500000, currency: "NGN", status: "paid", provider: "paystack",
    providerReference: `${PREFIX}${userId}-${planSlug}-${daysAgo}-${Math.random().toString(36).slice(2, 8)}`,
    paidAt: iso(-daysAgo), ...extra,
  }))!;
}

/** Goes through checkout and Paystack's confirmation, as a member would. */
async function buy(userId: number, planSlug: string) {
  const started = await payments.initializePayment(userId, planSlug);
  const transaction = (await orm.BillingTransaction.where({ providerReference: started.reference }).first())!;
  paystack.set(started.reference, { status: "success", amount: transaction.amountCents, currency: transaction.currency, paid_at: new Date().toISOString() });
  return { reference: started.reference, result: await payments.verifyPaymentForUser(userId, started.reference) };
}

function webhook(event: Record<string, unknown>) {
  const body = Buffer.from(JSON.stringify(event));
  return payments.handleWebhook(body, createHmac("sha512", SECRET).update(body).digest("hex"), event as any);
}

async function clear() {
  const users = (await orm.User.all()).filter((user) => user.email.startsWith(PREFIX));
  for (const user of users) {
    for (const entry of await orm.BillingTransaction.where({ userId: user.id }).all()) await orm.BillingTransaction.where({ id: entry.id }).delete();
    for (const table of ["NuggetTopUpOrder", "NuggetTopUpCreditLot", "NuggetTopUpRedemption"]) {
      await run(db.raw.sql([`DELETE FROM "${table}" WHERE "userId" = `, ""] as any, user.id).affectedCount().build()).catch(() => undefined);
    }
    await orm.User.where({ id: user.id }).delete();
  }
  for (const plan of (await orm.SubscriptionPlan.all()).filter((item) => item.slug.startsWith(PREFIX))) await orm.SubscriptionPlan.where({ id: plan.id }).delete();
  await run(db.raw.sql`DELETE FROM "NuggetTopUpBundle" WHERE "slug" LIKE ${`${PREFIX}%`}`.affectedCount().build()).catch(() => undefined);
}

suite("memberships (real database)", () => {
  const MONTHLY = `${PREFIX}monthly`;
  const ANNUAL = `${PREFIX}annual`;
  const TOP = `${PREFIX}top`;
  const realFetch = global.fetch;
  const secretBefore = process.env.PAYSTACK_SECRET_KEY;

  beforeAll(async () => {
    process.env.PAYSTACK_SECRET_KEY = SECRET;

    // Top-up tables are created by an operator, not by migrations. Create them here if this database lacks them.
    const { Client } = require("pg");
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    await client.query(readFileSync(join(__dirname, "../../ops/sql/20261123_topups.sql"), "utf8"));
    await client.end();
    // The table of opened Nuggets is created by the API the first time a member
    // opens one. On a database nobody has used yet, make it the same way.
    await (new NuggetsService(topups) as any).ensureAccessTables();

    await clear();
    for (const [slug, billingCycle, priceCents] of [[MONTHLY, "monthly", 500000], [ANNUAL, "annual", 5000000], [TOP, "monthly", 900000]] as const) {
      await orm.SubscriptionPlan.create({ slug, name: slug, priceCents, currency: "NGN", billingCycle, features: [], active: true, displayOrder: 50 });
    }
    await run(db.raw.sql`
      INSERT INTO "NuggetTopUpBundle" ("slug", "name", "credits", "priceCents", "currency")
      VALUES (${`${PREFIX}five`}, 'Five', 5, 100000, 'NGN') ON CONFLICT ("slug") DO NOTHING
    `.affectedCount().build());

    // The stand-in for Paystack: start a checkout, confirm a payment.
    global.fetch = (async (url: string, init?: { body?: string }) => {
      const answer = (body: unknown) => ({ ok: true, json: async () => body }) as Response;
      if (String(url).endsWith("/transaction/initialize")) {
        const reference = JSON.parse(init!.body!).reference;
        return answer({ status: true, data: { authorization_url: `https://checkout.example/${reference}`, access_code: "code", reference } });
      }
      const reference = decodeURIComponent(String(url).split("/transaction/verify/")[1] ?? "");
      const known = paystack.get(reference);
      return answer(known ? { status: true, data: { reference, ...known } } : { status: false, message: "Transaction reference not found" });
    }) as typeof fetch;
  });

  afterAll(async () => {
    global.fetch = realFetch;
    if (secretBefore === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = secretBefore;
    await clear();
  });

  it("a verified payment makes the member active for what the plan bought, and says when to look again", async () => {
    const id = await member("first");
    const { reference, result } = await buy(id, MONTHLY);
    expect(result).toMatchObject({ success: true, transactionStatus: "paid" });

    const user = await row(id);
    expect(user).toMatchObject({ membershipTier: "premium", subscriptionPlan: MONTHLY, subscriptionStatus: "active" });
    expect([28, 29, 30, 31]).toContain(daysFromNow(user.subscriptionExpiresAt));
    expect(user.subscriptionRecheckAt).toBe(user.subscriptionExpiresAt);

    // The months were fixed on the payment at checkout.
    expect((await orm.BillingTransaction.where({ providerReference: reference }).first())!.periodMonths).toBe(1);
    // Confirming the same payment twice (the callback and the webhook both do) changes nothing.
    await payments.verifyPaymentForUser(id, reference);
    expect((await row(id)).subscriptionExpiresAt).toBe(user.subscriptionExpiresAt);
  });

  it("editing a plan afterwards does not change what earlier payments bought", async () => {
    const id = await member("snapshot");
    await buy(id, MONTHLY);
    const before = (await row(id)).subscriptionExpiresAt;

    // An admin turns the monthly plan into an annual one.
    const plan = (await orm.SubscriptionPlan.where({ slug: MONTHLY }).first())!;
    await orm.SubscriptionPlan.where({ id: plan.id }).update({ billingCycle: "annual" });
    await membership.refreshMember(id);
    expect((await row(id)).subscriptionExpiresAt).toBe(before);

    // Even deleting the plan leaves the member with what they paid for.
    await orm.SubscriptionPlan.where({ id: plan.id }).delete();
    await membership.refreshMember(id);
    expect(await row(id)).toMatchObject({ subscriptionStatus: "active", subscriptionExpiresAt: before });

    await orm.SubscriptionPlan.create({ slug: MONTHLY, name: MONTHLY, priceCents: 500000, currency: "NGN", billingCycle: "monthly", features: [], active: true, displayOrder: 50 });
  });

  it("a member whose expiry was set by hand, with no entry behind it, keeps it until it runs out", async () => {
    const id = await member("byhand");
    await orm.User.where({ id }).update({ membershipTier: "premium", subscriptionPlan: ANNUAL, subscriptionStatus: "active", subscriptionExpiresAt: iso(20) });
    await membership.refreshMember(id);
    expect(await row(id)).toMatchObject({ subscriptionStatus: "active", subscriptionPlan: ANNUAL });
    expect(daysFromNow((await row(id)).subscriptionRecheckAt)).toBe(20);

    await membership.refreshMember(id, Date.now() + 21 * DAY);
    expect(await row(id)).toMatchObject({ subscriptionStatus: "grace", membershipTier: "premium" });
    await membership.refreshMember(id, Date.now() + 30 * DAY);
    expect(await row(id)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free" });
  });

  it("a payment from before the months were recorded still counts, by the plan's cycle", async () => {
    const id = await member("legacy");
    await paid(id, ANNUAL, 30);
    await membership.refreshMember(id);
    const user = await row(id);
    expect(user).toMatchObject({ subscriptionPlan: ANNUAL, subscriptionStatus: "active" });
    expect([334, 335, 336]).toContain(daysFromNow(user.subscriptionExpiresAt));
  });

  it("a month of a bigger plan bought during an annual plan applies now, and the year resumes after it", async () => {
    const id = await member("stacked");
    await paid(id, ANNUAL, 60, { periodMonths: 12 });
    await buy(id, TOP);

    const now = await row(id);
    expect(now).toMatchObject({ subscriptionPlan: TOP, subscriptionStatus: "active", membershipTier: "premium" });
    // Look again when the top month ends, about a month from now...
    expect([28, 29, 30, 31]).toContain(daysFromNow(now.subscriptionRecheckAt));
    // ...and the paid time ends a year plus a month after the annual payment.
    expect([333, 334, 335, 336, 337]).toContain(daysFromNow(now.subscriptionExpiresAt));

    // After the top month: back on the annual plan, not on "top" for the rest of the year.
    await membership.refreshMember(id, Date.now() + 40 * DAY);
    expect(await row(id)).toMatchObject({ subscriptionPlan: ANNUAL, subscriptionStatus: "active" });
  });

  it("the minute check moves members on when their time comes: grace, then expired and free", async () => {
    const ended = await member("ended");
    await paid(ended, MONTHLY, 40, { periodMonths: 1 });
    await membership.refreshMember(ended, Date.now() - 39 * DAY);
    const endedOn = Date.parse((await row(ended)).subscriptionExpiresAt!);
    // The row says what it said while the plan was running.
    expect(await row(ended)).toMatchObject({ membershipTier: "premium", subscriptionPlan: MONTHLY, subscriptionStatus: "active" });

    const longGone = await member("longgone");
    await paid(longGone, MONTHLY, 120, { periodMonths: 1 });
    // A member from before the recheck time was recorded: no recheck time at all.
    await orm.User.where({ id: longGone }).update({ membershipTier: "premium", subscriptionPlan: MONTHLY, subscriptionStatus: "active", subscriptionExpiresAt: iso(-89) });

    const current = await member("current");
    await buy(current, MONTHLY);
    const untouched = await row(current);

    // The check runs a day after the first member's plan ended. (A moment is
    // passed in, so the test does not depend on how long this month is.)
    const moment = endedOn + DAY;
    expect(await membership.refreshDueMembers(moment)).toBeGreaterThanOrEqual(2);

    const inGrace = await row(ended);
    expect(inGrace).toMatchObject({ subscriptionStatus: "grace", membershipTier: "premium", subscriptionPlan: MONTHLY });
    // Next look: when the three days of grace are over.
    expect(Date.parse(inGrace.subscriptionRecheckAt!) - endedOn).toBe(3 * DAY);
    expect(await row(longGone)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free", subscriptionRecheckAt: null });
    // A member whose time has not come is left alone.
    expect(await row(current)).toMatchObject({ subscriptionStatus: "active", subscriptionRecheckAt: untouched.subscriptionRecheckAt });

    // Nothing is due any more at that moment, so a second run finds none of these.
    const due = await db.runtime().query(db.raw.sql`
      SELECT COUNT(*)::int AS "total" FROM "User"
      WHERE "email" LIKE ${`${PREFIX}%`} AND ("subscriptionRecheckAt" <= ${new Date(moment).toISOString()}::timestamptz OR ("subscriptionRecheckAt" IS NULL AND "subscriptionExpiresAt" IS NOT NULL AND "subscriptionStatus" IN ('active', 'grace')))
    `.returnsRow({ total: "pg/int4@1" }).build());
    expect(due[0].total).toBe(0);

    // After the grace: expired and free.
    await membership.refreshDueMembers(endedOn + 4 * DAY);
    expect(await row(ended)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free", subscriptionRecheckAt: null });
  });

  it("a complimentary grant gives real access, stacks like a payment, and can be revoked", async () => {
    const id = await member("comp");
    const granted = await membership.grant({ userId: id, planSlug: ANNUAL, months: 3, note: "Launch partner" });
    expect(granted.transaction).toMatchObject({ provider: GRANT_PROVIDER, amountCents: 0, status: "paid", periodMonths: 3, note: "Launch partner" });

    const user = await row(id);
    expect(user).toMatchObject({ membershipTier: "premium", subscriptionPlan: ANNUAL, subscriptionStatus: "active" });
    expect([89, 90, 91, 92]).toContain(daysFromNow(user.subscriptionExpiresAt));

    // A grant cannot be "refunded", and a second revoke changes nothing.
    await expect(membership.withdraw(granted.transaction!.id, "refunded", "x")).rejects.toMatchObject({ status: 400 });
    expect(await membership.withdraw(granted.transaction!.id, "revoked", "Granted by mistake")).toMatchObject({ changed: true });
    expect(await membership.withdraw(granted.transaction!.id, "revoked", "again")).toMatchObject({ changed: false });

    // With the grant taken back, nothing is behind the membership: it ends at once.
    const after = await row(id);
    expect(after).toMatchObject({ membershipTier: "free", subscriptionPlan: "free", subscriptionStatus: "expired", subscriptionRecheckAt: null });
    expect(Math.abs(daysFromNow(after.subscriptionExpiresAt))).toBe(0);
    expect((await orm.BillingTransaction.where({ id: granted.transaction!.id }).first())!).toMatchObject({ status: "revoked", note: "Launch partner | Granted by mistake" });
  });

  it("refuses a grant of the free plan, of an unknown plan, or to an unknown member", async () => {
    const id = await member("nogrant");
    await expect(membership.grant({ userId: id, planSlug: "free", months: 1, note: "x" })).rejects.toMatchObject({ status: expect.any(Number) });
    await expect(membership.grant({ userId: id, planSlug: `${PREFIX}none`, months: 1, note: "x" })).rejects.toMatchObject({ status: 404 });
    await expect(membership.grant({ userId: 2_000_000_000, planSlug: ANNUAL, months: 1, note: "x" })).rejects.toMatchObject({ status: 404 });
    expect(await orm.BillingTransaction.where({ userId: id }).all()).toHaveLength(0);
  });

  it("a refund completed by Paystack takes the membership back; a partial refund only leaves a note", async () => {
    const id = await member("refund");
    const { reference } = await buy(id, MONTHLY);
    const entry = (await orm.BillingTransaction.where({ providerReference: reference }).first())!;

    await webhook({ event: "refund.processed", data: { status: "processed", transaction_reference: reference, refund_reference: "RF-1", amount: String(entry.amountCents - 1), currency: "NGN" } });
    expect((await orm.BillingTransaction.where({ id: entry.id }).first())!).toMatchObject({ status: "paid", note: expect.stringContaining("Partial refund") });
    expect(await row(id)).toMatchObject({ subscriptionStatus: "active", membershipTier: "premium" });

    await webhook({ event: "refund.processed", data: { status: "processed", transaction_reference: reference, refund_reference: "RF-2", amount: String(entry.amountCents), currency: "NGN" } });
    expect((await orm.BillingTransaction.where({ id: entry.id }).first())!).toMatchObject({ status: "refunded", note: expect.stringContaining("RF-2") });
    // With the only payment refunded there is nothing behind the membership: it ends at once.
    expect(await row(id)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free" });
    // A second delivery of the same refund changes nothing.
    await webhook({ event: "refund.processed", data: { status: "processed", transaction_reference: reference, refund_reference: "RF-2", amount: String(entry.amountCents), currency: "NGN" } });
    expect((await orm.BillingTransaction.where({ id: entry.id }).first())!.status).toBe("refunded");

    // A refund for a reference that is not ours is ignored without error.
    await expect(webhook({ event: "refund.processed", data: { transaction_reference: "someone-elses-reference", amount: "100" } })).resolves.toEqual({ received: true });
    // A webhook with a wrong signature is refused.
    await expect(payments.handleWebhook(Buffer.from("{}"), "bad-signature", { event: "refund.processed" } as any)).rejects.toMatchObject({ status: 401 });
  });

  it("an admin can mark a payment refunded; a payment cannot be 'revoked'", async () => {
    const id = await member("manual");
    await paid(id, ANNUAL, 400, { periodMonths: 12 });
    const { reference } = await buy(id, MONTHLY);
    const entry = (await orm.BillingTransaction.where({ providerReference: reference }).first())!;

    await expect(membership.withdraw(entry.id, "revoked", "x")).rejects.toMatchObject({ status: 400 });
    await membership.withdraw(entry.id, "refunded", "Refunded by bank transfer");
    // The remaining history is an annual plan that ended over a month ago.
    expect(await row(id)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free" });
    await expect(membership.withdraw(987654321, "refunded", "x")).rejects.toMatchObject({ status: 404 });
  });

  it("a refunded payment cannot be confirmed back to paid, by the member or by a late Paystack event", async () => {
    const id = await member("reconfirm");
    const { reference } = await buy(id, MONTHLY);
    const entry = (await orm.BillingTransaction.where({ providerReference: reference }).first())!;
    await membership.withdraw(entry.id, "refunded", "Refunded by bank transfer");
    expect(await row(id)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free" });

    // Paystack still reports the original charge as successful.
    await expect(payments.verifyPaymentForUser(id, reference)).rejects.toMatchObject({ status: 400 });
    await webhook({ event: "charge.success", data: { reference } }).catch(() => undefined);

    expect((await orm.BillingTransaction.where({ id: entry.id }).first())!.status).toBe("refunded");
    expect(await row(id)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free" });
  });

  it("a refresh that was already under way cannot undo a refund recorded meanwhile", async () => {
    const id = await member("stale");
    const { reference } = await buy(id, MONTHLY);
    const entry = (await orm.BillingTransaction.where({ providerReference: reference }).first())!;

    // Another piece of work is in the middle of this member's membership.
    const { Client } = require("pg");
    const holder = new Client({ connectionString: process.env.DATABASE_URL });
    await holder.connect();
    await holder.query("BEGIN");
    await holder.query("SELECT pg_advisory_xact_lock(4202, $1::int)", [id]);

    try {
      // The minute check starts for this member and has to wait its turn...
      let finished = false;
      const refresh = membership.refreshMember(id).then((result) => { finished = true; return result; });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(finished).toBe(false);

      // ...and the payment is refunded before it gets going.
      await orm.BillingTransaction.where({ id: entry.id }).update({ status: "refunded" });
      await holder.query("COMMIT");
      await refresh;
    } finally {
      await holder.query("ROLLBACK").catch(() => undefined);
      await holder.end();
    }

    // It read the entries after waiting, so it saw the refund.
    expect(await row(id)).toMatchObject({ subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free" });
  });

  it("refreshes of one member at the same time all agree, and do not hold up other members", async () => {
    const first = await member("busy");
    const second = await member("other");
    await buy(first, MONTHLY);
    await buy(second, ANNUAL);

    const results = await Promise.all([
      ...Array.from({ length: 8 }, () => membership.refreshMember(first)),
      ...Array.from({ length: 8 }, () => membership.refreshMember(second)),
    ]);

    expect(new Set(results.slice(0, 8).map((result) => JSON.stringify(result))).size).toBe(1);
    expect(await row(first)).toMatchObject({ subscriptionStatus: "active", subscriptionPlan: MONTHLY });
    expect(await row(second)).toMatchObject({ subscriptionStatus: "active", subscriptionPlan: ANNUAL });
  });

  it("unused Top-up credits survive a renewal and an upgrade; a refunded Top-up loses its unspent credits", async () => {
    const id = await member("credits");
    await buy(id, MONTHLY);
    const topUp = await buy(id, `topup:${PREFIX}five`);
    expect(topUp.result).toMatchObject({ purchaseType: "topup" });
    expect((await topups.getWallet(id)).balance).toBe(5);

    await buy(id, MONTHLY); // renewal
    expect((await topups.getWallet(id)).balance).toBe(5);
    await buy(id, TOP); // upgrade
    expect(await topups.getWallet(id)).toMatchObject({ balance: 5, invalidated: 0 });

    // One credit is spent, then the Top-up is refunded: the four unspent credits go, the opened Nugget stays.
    await topups.redeem(id, `${PREFIX}nugget`, iso(30));
    const entry = (await orm.BillingTransaction.where({ providerReference: topUp.reference }).first())!;
    expect(await membership.withdraw(entry.id, "refunded", "Customer asked")).toMatchObject({ changed: true, creditsWithdrawn: 4 });
    expect(await topups.getWallet(id)).toMatchObject({ balance: 0, invalidated: 4 });
    expect((await topups.getRedeemedIds(id)).has(`${PREFIX}nugget`)).toBe(true);
    // The membership itself is untouched by a Top-up refund.
    expect(await row(id)).toMatchObject({ subscriptionStatus: "active", subscriptionPlan: TOP });
  });
});
