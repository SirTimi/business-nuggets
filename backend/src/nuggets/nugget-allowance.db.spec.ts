/*
 * The monthly selection allowance against a real Postgres database.
 * Runs only when NUGGET_LIST_DB_TESTS=1 (see nugget-list.query.db.spec.ts).
 */
import { db } from "../prisma/db";
import { TopUpsService } from "../topups/topups.service";
import { NuggetsService } from "./nuggets.service";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "allowance-test-";
const orm = db.orm.public;
const service = new NuggetsService(new TopUpsService());
const DAY = 24 * 3600_000;

function nuggetRow(index: number) {
  return {
    id: `${PREFIX}${index}`, slug: `${PREFIX}${index}`, number: 930000 + index, title: `Allowance ${index}`,
    topic: "Leadership", tag: "leadership", scriptureRef: "Proverbs 1:1", scriptureText: "Text", image: "/i.png",
    keyPrinciple: "Principle", marketplaceApplication: "Apply", details: "The full teaching", practicalActionPlan: ["Step"], duration: "00:00",
    isGold: false, book: "Proverbs", bibleSection: "Wisdom Literature", challenges: [], status: "published", featured: false,
    // Old, so none of these is one of the three newest (the public previews) once the fillers below exist.
    publishedAt: new Date(Date.UTC(2020, 0, 1 + index)).toISOString(), updatedAt: new Date().toISOString(),
  };
}

const run = (statement: any) => db.runtime().execute(statement);

async function setPolicy(planSlug: string, maxNuggets: number) {
  await run(db.raw.sql`
    INSERT INTO "SubscriptionAccessPolicy" ("planSlug", "maxNuggets", "accessDurationHours", "quotaWindowHours")
    VALUES (${planSlug}, ${maxNuggets}, 24, 24)
    ON CONFLICT ("planSlug") DO UPDATE SET "maxNuggets" = EXCLUDED."maxNuggets"
  `.affectedCount().build());
}

async function grantCount(userId: number) {
  const rows = await db.runtime().query(db.raw.sql`
    SELECT COUNT(*)::int AS "total" FROM "NuggetAccessGrant" WHERE "userId" = ${userId}
  `.returnsRow({ total: "pg/int4@1" }).build());
  return rows[0].total;
}

/** Moves a member's current selections and allowance period into the past, as if a month went by. */
async function aMonthPasses(userId: number) {
  const started = new Date(Date.now() - 35 * DAY).toISOString();
  const ended = new Date(Date.now() - 4 * DAY).toISOString();
  await run(db.raw.sql`UPDATE "NuggetAccessSession" SET "startedAt" = ${started}::timestamptz, "expiresAt" = ${ended}::timestamptz WHERE "userId" = ${userId}`.affectedCount().build());
  await run(db.raw.sql`UPDATE "NuggetAccessGrant" SET "openedAt" = ${started}::timestamptz, "expiresAt" = ${ended}::timestamptz WHERE "userId" = ${userId}`.affectedCount().build());
}

async function clear() {
  const users = (await orm.User.all()).filter((user) => user.email.startsWith(PREFIX));
  for (const user of users) {
    await run(db.raw.sql`DELETE FROM "NuggetAccessGrant" WHERE "userId" = ${user.id}`.affectedCount().build()).catch(() => undefined);
    await run(db.raw.sql`DELETE FROM "NuggetAccessSession" WHERE "userId" = ${user.id}`.affectedCount().build()).catch(() => undefined);
    for (const row of await orm.BillingTransaction.where({ userId: user.id }).all()) await orm.BillingTransaction.where({ id: row.id }).delete();
    await orm.User.where({ id: user.id }).delete();
  }
  for (const nugget of (await orm.Nugget.all()).filter((row) => row.id.startsWith(PREFIX))) await orm.Nugget.where({ id: nugget.id }).delete();
  await run(db.raw.sql`DELETE FROM "SubscriptionAccessPolicy" WHERE "planSlug" = ${`${PREFIX}annual`}`.affectedCount().build()).catch(() => undefined);
}

suite("monthly selection allowance (real database)", () => {
  const slug = (index: number) => `${PREFIX}${index}`;
  const open = (userId: number, index: number) => service.getNuggetBySlug(slug(index), userId) as Promise<any>;
  let freeLimitBefore: number | null = null;
  let free = 0;
  let annual = 0;

  beforeAll(async () => {
    // The first call creates the access tables, exactly as the running API does.
    await (service as any).ensureAccessTables();
    await clear();

    for (let index = 1; index <= 12; index += 1) await orm.Nugget.create(nuggetRow(index) as never);
    // Three newer Nuggets take the three public-preview places, so the twelve above need an allowance.
    for (let index = 13; index <= 15; index += 1) {
      await orm.Nugget.create({ ...nuggetRow(index), publishedAt: new Date(Date.now() + index * DAY).toISOString() } as never);
    }

    const existing = await db.runtime().query(db.raw.sql`
      SELECT "maxNuggets" FROM "SubscriptionAccessPolicy" WHERE "planSlug" = 'free'
    `.returnsRow({ maxNuggets: "pg/int4@1" }).build());
    freeLimitBefore = existing[0]?.maxNuggets ?? null;
    await setPolicy("free", 3);
    await setPolicy(`${PREFIX}annual`, 2);

    free = (await orm.User.create({ name: "Free Member", email: `${PREFIX}free@example.com`, passwordHash: "x" }))!.id;
    annual = (await orm.User.create({
      name: "Annual Member", email: `${PREFIX}annual@example.com`, passwordHash: "x",
      membershipTier: "premium", subscriptionPlan: `${PREFIX}annual`, subscriptionStatus: "active",
      subscriptionExpiresAt: new Date(Date.now() + 300 * DAY).toISOString(),
    }))!.id;
    // The annual member's one payment, two months ago.
    await orm.BillingTransaction.create({
      userId: annual, planSlug: `${PREFIX}annual`, amountCents: 890000, currency: "NGN", status: "paid", provider: "paystack",
      providerReference: `${PREFIX}ref-${Date.now()}`, paidAt: new Date(Date.now() - 65 * DAY).toISOString(),
    });
  });

  afterAll(async () => {
    await clear();
    if (freeLimitBefore === null) await run(db.raw.sql`DELETE FROM "SubscriptionAccessPolicy" WHERE "planSlug" = 'free'`.affectedCount().build());
    else await setPolicy("free", freeLimitBefore);
  });

  it("many requests at once open exactly the allowance, never more", async () => {
    // Ten different Nuggets requested together by a member allowed three.
    const results = await Promise.allSettled(Array.from({ length: 10 }, (_, index) => open(free, index + 1)));
    const opened = results.filter((result) => result.status === "fulfilled");
    const refused = results.filter((result) => result.status === "rejected") as PromiseRejectedResult[];

    expect(opened).toHaveLength(3);
    expect(refused).toHaveLength(7);
    for (const refusal of refused) expect(refusal.reason.getResponse()).toMatchObject({ code: "NUGGET_QUOTA_REACHED", maxNuggets: 3 });
    expect(await grantCount(free)).toBe(3);
  });

  it("opening the same Nugget many times at once uses one place", async () => {
    await run(db.raw.sql`DELETE FROM "NuggetAccessGrant" WHERE "userId" = ${free}`.affectedCount().build());
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => open(free, 5)));
    expect(results.every((result) => result.status === "fulfilled")).toBe(true);
    expect(await grantCount(free)).toBe(1);
    // Two places are still free.
    await expect(open(free, 6)).resolves.toBeDefined();
    await expect(open(free, 7)).resolves.toBeDefined();
    await expect(open(free, 8)).rejects.toMatchObject({ status: 403 });
  });

  it("a free member's selections end with the month: reopening one uses the new month's allowance", async () => {
    await aMonthPasses(free);
    // Last month's three are no longer open. Each reopening takes a place.
    const reopened = await open(free, 5);
    expect(reopened).toMatchObject({ previewOnly: true });
    // A free member's opening ends with the month's allowance, about a month from now.
    const days = (Date.parse(reopened.accessExpiresAt) - Date.now()) / DAY;
    expect(days).toBeGreaterThan(27);
    expect(days).toBeLessThan(32);
    await expect(open(free, 6)).resolves.toBeDefined();
    await expect(open(free, 9)).resolves.toBeDefined();
    await expect(open(free, 7)).rejects.toMatchObject({ status: 403 });
  });

  it("an annual member keeps last month's selections, and they do not use this month's allowance", async () => {
    // Month one: the plan allows two.
    const first = await open(annual, 1);
    expect(first).toMatchObject({ details: "The full teaching" });
    // A first opening already lasts as long as the paid access (plan end plus
    // the three-day grace), not just to the end of this month's allowance.
    const paidUntil = Date.now() + 303 * DAY;
    expect(Math.abs(Date.parse(first.accessExpiresAt) - paidUntil)).toBeLessThan(60_000);
    await expect(open(annual, 2)).resolves.toBeDefined();
    await aMonthPasses(annual);

    // Month two. They paid once, two months ago, so no payment has happened since these were opened.
    const kept = await open(annual, 1);
    expect(kept).toMatchObject({ details: "The full teaching", accessRestored: true });
    await expect(open(annual, 2)).resolves.toMatchObject({ accessRestored: true });

    // Rereading them took nothing: both of this month's places are still available.
    await expect(open(annual, 3)).resolves.toBeDefined();
    await expect(open(annual, 4)).resolves.toBeDefined();
    // The third new one is beyond the plan (with no Top-up credit to spend).
    await expect(open(annual, 5)).rejects.toBeDefined();
    // And all four are open in the Library list too.
    const list = (await service.getPublishedNuggets({ slugs: [slug(1), slug(2), slug(3), slug(4), slug(5)], limit: "20" } as any, annual)) as any;
    const state = Object.fromEntries(list.data.map((row: any) => [row.slug, row.accessAvailable && !row.accessLocked]));
    expect(state).toMatchObject({ [slug(1)]: true, [slug(2)]: true, [slug(3)]: true, [slug(4)]: true });
    expect(list.data.find((row: any) => row.slug === slug(5)).accessLocked).toBe(true);
  });

  it("when the paid plan ends, the kept selections end with it", async () => {
    await orm.User.where({ id: annual }).update({ subscriptionExpiresAt: new Date(Date.now() - 10 * DAY).toISOString(), subscriptionStatus: "expired", membershipTier: "free", subscriptionPlan: "free" });
    const list = (await service.getPublishedNuggets({ slugs: [slug(1), slug(3)], limit: "20" } as any, annual)) as any;
    for (const row of list.data) expect(row.accessRestored).toBeUndefined();
  });
});
