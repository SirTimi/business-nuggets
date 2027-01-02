/*
 * The Library's counts, against a real Postgres database.
 * Runs only when NUGGET_LIST_DB_TESTS=1 (see nugget-list.query.db.spec.ts).
 */
import { db } from "../prisma/db";
import { challengeBySlug, challengePage, forgetNuggetSummaries, publishedSummary, slugify } from "./nugget-summary.query";

const suite = process.env.NUGGET_LIST_DB_TESTS === "1" ? describe : describe.skip;
const PREFIX = "sumq-";

function nugget(number: number, book: string, challenges: string[], status = "published", scriptureRef = "See the notes") {
  return {
    id: `${PREFIX}${number}`, slug: `${PREFIX}slug-${number}`, number: 700000 + number, title: `Summary ${number}`,
    topic: "Leadership", tag: "leadership", scriptureRef, scriptureText: "Text", image: "/i.png",
    keyPrinciple: "Principle", marketplaceApplication: "Apply", practicalActionPlan: [], duration: "00:00",
    isGold: false, book, bibleSection: "Wisdom Literature", challenges, status, featured: false,
    publishedAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}

async function clear() {
  await db.runtime().execute(db.raw.sql`DELETE FROM "Nugget" WHERE "id" LIKE ${`${PREFIX}%`}`.affectedCount().build());
}

suite("Library counts, against Postgres", () => {
  beforeAll(async () => {
    await clear();
    const rows = [
      nugget(1, "SQ-Alpha", ["SQ Cash flow", "SQ Hiring well"]),
      nugget(2, "SQ-Alpha", ["SQ Cash flow"]),
      nugget(3, "SQ-Beta", ["SQ Cash flow", "SQ 100% effort_now"]),
      nugget(4, "SQ-Beta", []),
      // A draft is never counted.
      nugget(5, "SQ-Alpha", ["SQ Cash flow", "SQ Draft only"], "draft"),
    ];
    for (const row of rows) await db.orm.public.Nugget.create(row as never);
  });

  beforeEach(forgetNuggetSummaries);
  afterAll(clear);

  it("counts published Nuggets per book", async () => {
    const summary = await publishedSummary();
    const mine = Object.fromEntries(summary.books.filter((row) => row.book.startsWith("SQ-")).map((row) => [row.book, row.count]));
    expect(mine).toEqual({ "SQ-Alpha": 2, "SQ-Beta": 2 });
    expect(summary.total).toBe(summary.books.reduce((sum, row) => sum + row.count, 0));
    // Every published Nugget here has the topic "Leadership"; the draft is not counted.
    expect(summary.topics.find((row) => row.topic === "Leadership")?.count).toBeGreaterThanOrEqual(4);
    expect(summary.topics.map((row) => row.topic)).toEqual([...summary.topics.map((row) => row.topic)].sort((a, b) => a.localeCompare(b)));
  });

  it("reads a Nugget's book from its Scripture reference, as the website does", async () => {
    const before = (await publishedSummary()).books.find((row) => row.book === "Obadiah")?.count ?? 0;
    // Stored under a wrong book name, but the reference says Obadiah.
    await db.orm.public.Nugget.create(nugget(7, "SQ-Alpha", [], "published", "Obadiah 1:3") as never);
    forgetNuggetSummaries();
    const summary = await publishedSummary();
    expect(summary.books.find((row) => row.book === "Obadiah")?.count).toBe(before + 1);
    expect(summary.books.find((row) => row.book === "SQ-Alpha")?.count).toBe(2);
    await db.runtime().execute(db.raw.sql`DELETE FROM "Nugget" WHERE "id" = ${`${PREFIX}7`}`.affectedCount().build());
  });

  it("lists challenges with their counts and newest Nugget, most used first", async () => {
    const page = await challengePage({ search: "SQ ", offset: 0, limit: 24 });
    expect(page.total).toBe(3);
    expect(page.items).toEqual([
      { name: "SQ Cash flow", slug: "sq-cash-flow", count: 3, firstTitle: "Summary 3", topic: "Leadership" },
      { name: "SQ 100% effort_now", slug: "sq-100-effort-now", count: 1, firstTitle: "Summary 3", topic: "Leadership" },
      { name: "SQ Hiring well", slug: "sq-hiring-well", count: 1, firstTitle: "Summary 1", topic: "Leadership" },
    ]);
  });

  it("keeps only the challenges of the topics asked for, by their stored names", async () => {
    const setTopic = (topic: string) =>
      db.runtime().execute(db.raw.sql`UPDATE "Nugget" SET "topic" = ${topic} WHERE "id" = ${`${PREFIX}3`}`.affectedCount().build());
    await setTopic("B05T04 SQ Integrity");
    forgetNuggetSummaries();
    try {
      const page = await challengePage({ search: "SQ ", topics: ["No such topic", "  b05t04 sq INTEGRITY "], offset: 0, limit: 24 });
      // Nugget 3 carries two challenges; within this topic each is counted once.
      expect(page.total).toBe(2);
      expect(page.items).toEqual([
        { name: "SQ 100% effort_now", slug: "sq-100-effort-now", count: 1, firstTitle: "Summary 3", topic: "B05T04 SQ Integrity" },
        { name: "SQ Cash flow", slug: "sq-cash-flow", count: 1, firstTitle: "Summary 3", topic: "B05T04 SQ Integrity" },
      ]);
      // The newest Nugget's topic labels the card when no topic is asked for.
      const all = await challengePage({ search: "SQ Cash", offset: 0, limit: 24 });
      expect(all.items[0]).toMatchObject({ count: 3, topic: "B05T04 SQ Integrity" });
      // A topic no published Nugget has gives nothing, and part of a name is not a match.
      expect((await challengePage({ search: "SQ ", topics: ["SQ Integrity"], offset: 0, limit: 24 })).total).toBe(0);
    } finally {
      await setTopic("Leadership");
    }
  });

  it("pages through challenges without repeats and keeps the full total", async () => {
    const first = await challengePage({ search: "SQ ", offset: 0, limit: 2 });
    const second = await challengePage({ search: "SQ ", offset: 2, limit: 2 });
    expect(first.total).toBe(3);
    expect(second.total).toBe(3);
    expect([...first.items, ...second.items].map((item) => item.name)).toEqual(["SQ Cash flow", "SQ 100% effort_now", "SQ Hiring well"]);
  });

  it("takes % and _ in a search as plain characters", async () => {
    expect((await challengePage({ search: "100% effort_", offset: 0, limit: 24 })).items.map((item) => item.name)).toEqual(["SQ 100% effort_now"]);
    expect((await challengePage({ search: "sq 1__", offset: 0, limit: 24 })).total).toBe(0);
  });

  it("never lists a challenge that only a draft carries", async () => {
    expect((await challengePage({ search: "SQ Draft only", offset: 0, limit: 24 })).total).toBe(0);
    expect(await challengeBySlug("sq-draft-only")).toBeNull();
  });

  it("finds the challenge a page address stands for", async () => {
    expect(await challengeBySlug("sq-cash-flow")).toEqual({ name: "SQ Cash flow", slug: "sq-cash-flow", count: 3 });
    expect(await challengeBySlug("SQ-Cash-Flow")).toEqual({ name: "SQ Cash flow", slug: "sq-cash-flow", count: 3 });
    expect(await challengeBySlug(slugify("SQ 100% effort_now"))).toMatchObject({ name: "SQ 100% effort_now", count: 1 });
    expect(await challengeBySlug("sq-no-such-challenge")).toBeNull();
    expect(await challengeBySlug("---")).toBeNull();
  });

  it("keeps an answer for a minute instead of asking the database again", async () => {
    await publishedSummary();
    await db.orm.public.Nugget.create(nugget(6, "SQ-Alpha", []) as never);
    const kept = await publishedSummary();
    expect(kept.books.find((row) => row.book === "SQ-Alpha")?.count).toBe(2);
    forgetNuggetSummaries();
    const fresh = await publishedSummary();
    expect(fresh.books.find((row) => row.book === "SQ-Alpha")?.count).toBe(3);
  });
});
