/*
 * Runs the real list queries against a real Postgres database, and checks the
 * in-memory stand-in used by the other tests gives the same answers.
 *
 * It needs a migrated, empty-enough database in DATABASE_URL, so it only runs
 * when NUGGET_LIST_DB_TESTS=1 (set in the Checks workflow, where a throwaway
 * database exists). Rows it creates are removed again.
 */
import { db } from "../prisma/db";
import { findPublishedNuggetPage, likeLiteral } from "./nugget-list.query";
import { fakeNuggetListQuery } from "./nugget-list.query.fake";
import type { NuggetListFilters, NuggetListSort } from "./nugget-list.types";

const enabled = process.env.NUGGET_LIST_DB_TESTS === "1";
const suite = enabled ? describe : describe.skip;

type Row = Record<string, any>;

const PREFIX = "listq-";
const topics = ["Leadership", "Stewardship", "Integrity", "Planning"];

function seed(number: number): Row {
  const topic = topics[number % 4];
  return {
    id: `${PREFIX}${number}`,
    slug: `${PREFIX}teaching-${number}`,
    number: 900000 + number,
    title:
      number === 7 ? "Honest Scales in Pricing"
      : number === 9 ? "O'Brien and 100% Effort_Now"
      : number === 11 ? "Effort that is 1000 strong"
      : `Diligence leads to profit ${String(number).padStart(2, "0")}`,
    topic,
    tag: topic.toLowerCase(),
    scriptureRef: number === 9 ? "Nehemiah 2:5" : `Proverbs ${number}:1`,
    scriptureText: "A false balance is abomination to the Lord.",
    image: "/media-placeholder.svg",
    keyPrinciple: `Honest measures build trust ${number}`,
    marketplaceApplication: "Price fairly.",
    practicalActionPlan: ["Step one", "Step two"],
    duration: "00:00",
    isGold: number % 6 === 0,
    // Book and section names no other test uses, so filters on them select only these rows.
    book: number === 9 ? "LQ-Nehemiah" : "LQ-Proverbs",
    bibleSection: number === 9 ? "LQ History" : "LQ Wisdom Literature",
    challenges: ["Integrity"],
    status: number > 40 ? "draft" : "published",
    featured: number % 10 === 0,
    audioUrl: null,
    nuggetAudioUrl: null,
    publishedAt: new Date(Date.UTC(2026, 10, 1, 6, number)).toISOString(),
    updatedAt: new Date().toISOString(),
    details: "Full teaching text. ".repeat(50),
  };
}

const rows = Array.from({ length: 45 }, (_, index) => seed(index + 1));
const fake = fakeNuggetListQuery(() => rows);

async function clear() {
  await db.runtime().execute(db.raw.sql`DELETE FROM "Nugget" WHERE "id" LIKE ${`${PREFIX}%`}`.affectedCount().build());
}

suite("published Nugget list, against Postgres", () => {
  beforeAll(async () => {
    await clear();
    for (const row of rows) await db.orm.public.Nugget.create(row as never);
  });

  afterAll(async () => {
    await clear();
  });

  // Other tests may leave published rows behind in a shared database, so every
  // comparison is narrowed to this file's own rows.
  const mine = (list: Row[]) => list.filter((row) => String(row.id).startsWith(PREFIX));

  async function both(filters: NuggetListFilters, sort: NuggetListSort, offset: number, limit: number, firstIds: string[] = []) {
    const real = await findPublishedNuggetPage({ filters, sort, offset, limit, firstIds });
    const stand = await fake.findPublishedNuggetPage({ filters, sort, offset, limit, firstIds });
    return { real, stand };
  }

  it("returns card fields only: no teaching text or action plan leaves the database", async () => {
    const { rows: page } = await findPublishedNuggetPage({ filters: { search: "Honest Scales", book: "LQ-Proverbs" }, sort: "oldest", offset: 0, limit: 5 });
    const card = mine(page)[0];
    expect(card.title).toBe("Honest Scales in Pricing");
    expect(card).not.toHaveProperty("details");
    expect(card).not.toHaveProperty("practicalActionPlan");
    expect(card.challenges).toEqual(["Integrity"]);
  });

  it("never returns a draft", async () => {
    const { rows: page } = await findPublishedNuggetPage({ filters: { search: "Diligence leads to profit 4", book: "LQ-Proverbs" }, sort: "oldest", offset: 0, limit: 500 });
    expect(mine(page).map((row) => row.number)).toEqual([900040]);
  });

  const cases: Array<[string, NuggetListFilters]> = [
    ["a search by title", { search: "honest scales" }],
    ["a search by Scripture reference", { search: "nehemiah 2" }],
    ["a search by topic", { search: "stewardship" }],
    ["a search with a quote in it", { search: "o'brien" }],
    ["a search containing % and _ taken literally", { search: "100% effort_" }],
    ["a search in another case, with spaces around it", { search: "  HONEST scales  " }],
    ["a topic filter in another case", { topic: "INTEGRITY" }],
    ["a book filter", { book: "lq-nehemiah" }],
    ["a Bible section filter", { bibleSection: "lq wisdom literature" }],
    ["Gold only", { gold: true }],
    ["non-Gold featured in a topic", { gold: false, featured: true, topic: "Integrity" }],
    ["nothing matching", { search: "zzz-no-such-nugget" }],
  ];

  for (const [name, filters] of cases) {
    it(`agrees with the stand-in for ${name}`, async () => {
      for (const sort of ["oldest", "newest", "title-asc", "title-desc"] as const) {
        const { real, stand } = await both({ ...filters }, sort, 0, 500);
        expect(mine(real.rows).map((row) => row.id)).toEqual(stand.rows.map((row) => row.id));
      }
    });
  }

  it("pages without gaps or repeats, and reports the full count", async () => {
    const filters = { bibleSection: "LQ Wisdom Literature" };
    const whole = await fake.findPublishedNuggetPage({ filters, sort: "oldest", offset: 0, limit: 500 });
    expect(whole.total).toBe(39);
    const seen: string[] = [];
    for (let offset = 0; offset < 49; offset += 7) {
      const page = await findPublishedNuggetPage({ filters: { ...filters, search: "" }, sort: "oldest", offset, limit: 7 });
      seen.push(...page.rows.map((row) => row.id));
      expect(page.total).toBe(whole.total);
    }
    expect(seen).toEqual(whole.rows.map((row) => row.id));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("puts the chosen Nuggets first and keeps paging consistent", async () => {
    const firstIds = [`${PREFIX}20`, `${PREFIX}3`, `${PREFIX}45` /* a draft: must not appear */, `${PREFIX}8`];
    const filters = { book: "LQ-Proverbs", search: "diligence" };
    const collected: string[] = [];
    for (let offset = 0; offset < 12; offset += 4) {
      const { real, stand } = await both(filters, "oldest", offset, 4, firstIds);
      expect(real.rows.map((row) => row.id)).toEqual(stand.rows.map((row) => row.id));
      expect(real.total).toBe(stand.total);
      collected.push(...real.rows.map((row) => row.id));
    }
    expect(collected.slice(0, 3)).toEqual([`${PREFIX}3`, `${PREFIX}8`, `${PREFIX}20`]);
    expect(collected).not.toContain(`${PREFIX}45`);
    expect(new Set(collected).size).toBe(collected.length);
  });

  it("treats the visitor's text as text, not as a pattern", () => {
    expect(likeLiteral("100%_\\")).toBe("100\\%\\_\\\\");
  });
});
