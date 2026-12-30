/*
 * The popular-Nuggets ranking, against a real Postgres database.
 * Runs only when NUGGET_LIST_DB_TESTS=1 (see nugget-list.query.db.spec.ts).
 */
import { db } from "../prisma/db";
import { DiscoveryService } from "./discovery.service";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "popq-";

function nugget(number: number, status = "published") {
  return {
    id: `${PREFIX}${number}`, slug: `${PREFIX}slug-${number}`, number: 800000 + number, title: `Popular ${number}`,
    topic: "Leadership", tag: "leadership", scriptureRef: "Proverbs 1:1", scriptureText: "Text", image: "/i.png",
    keyPrinciple: "Principle", marketplaceApplication: "Apply", practicalActionPlan: [], duration: "00:00",
    isGold: false, book: "Proverbs", bibleSection: "Wisdom Literature", challenges: [], status, featured: false,
    publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

async function clear() {
  await db.runtime().execute(db.raw.sql`DELETE FROM "AnalyticsEvent" WHERE "visitorId" LIKE ${`${PREFIX}%`}`.affectedCount().build());
  await db.runtime().execute(db.raw.sql`DELETE FROM "Nugget" WHERE "id" LIKE ${`${PREFIX}%`}`.affectedCount().build());
}

suite("popular Nuggets, against Postgres", () => {
  beforeAll(async () => {
    await clear();
    for (const row of [nugget(1), nugget(2), nugget(3), nugget(4, "draft")]) await db.orm.public.Nugget.create(row as never);
    const events: Array<[string, string | null, string, number]> = [
      ...Array.from({ length: 5 }, (): [string, string, string, number] => ["view", `${PREFIX}2`, "web", 1]),
      ...Array.from({ length: 3 }, (): [string, string, string, number] => ["view", `${PREFIX}1`, "web", 2]),
      ["view", `${PREFIX}3`, "web", 80],   // outside a 30-day window
      ["view", `${PREFIX}4`, "web", 1],    // a draft
      ["click", `${PREFIX}3`, "web", 1],   // not a view
      ["view", null, "web", 1],            // no Nugget
    ];
    let index = 0;
    for (const [eventType, nuggetId, platform, age] of events) {
      await db.orm.public.AnalyticsEvent.create({ eventType, nuggetId, platform, visitorId: `${PREFIX}${index++}`, createdAt: daysAgo(age) } as never);
    }
  });

  afterAll(clear);

  const mine = (rows: Array<{ nuggetId: string }>) => rows.filter((row) => row.nuggetId.startsWith(PREFIX));

  it("counts views of published Nuggets inside the window, most viewed first", async () => {
    const result = await new DiscoveryService().getPopularNuggets(20, 30);
    expect(result.days).toBe(30);
    expect(mine(result.data)).toEqual([
      { nuggetId: `${PREFIX}2`, slug: `${PREFIX}slug-2`, title: "Popular 2", topic: "Leadership", viewCount: 5 },
      { nuggetId: `${PREFIX}1`, slug: `${PREFIX}slug-1`, title: "Popular 1", topic: "Leadership", viewCount: 3 },
    ]);
  });

  it("widens with the window and honours the limit", async () => {
    expect(mine((await new DiscoveryService().getPopularNuggets(20, 90)).data).map((row) => row.nuggetId)).toEqual([`${PREFIX}2`, `${PREFIX}1`, `${PREFIX}3`]);
    expect((await new DiscoveryService().getPopularNuggets(1, 30)).data).toHaveLength(1);
  });
});
