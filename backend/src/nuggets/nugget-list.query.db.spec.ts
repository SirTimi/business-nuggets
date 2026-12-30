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
    // Row 13 has a reference no book is recognised in, so its stored name ("Psalm") decides.
    scriptureRef: number === 9 ? "Nehemiah 2:5" : number === 13 ? "See the notes" : `Proverbs ${number}:1`,
    scriptureText: "A false balance is abomination to the Lord.",
    image: "/media-placeholder.svg",
    keyPrinciple: `Honest measures build trust ${number}`,
    marketplaceApplication: number === 21 ? "Negotiate supplier terms early." : "Price fairly.",
    practicalActionPlan: number === 22 ? ["Audit the ledger weekly", "Step two"] : ["Step one", "Step two"],
    duration: "00:00",
    isGold: number % 6 === 0,
    // The stored book is deliberately not the real one: a Nugget's book is
    // read from its Scripture reference first, as the website reads it.
    book: number === 9 ? "LQ-Nehemiah" : number === 13 ? "Psalm" : "LQ-Proverbs",
    bibleSection: number === 9 ? "LQ History" : "LQ Wisdom Literature",
    // Every fifth row carries a second challenge; every eighth has a narration track.
    challenges: number % 5 === 0 ? ["Integrity", "LQ Cash flow"] : ["Integrity"],
    status: number > 40 ? "draft" : "published",
    featured: number % 10 === 0,
    audioUrl: number % 9 === 0 ? `r2://listq/music-${number}.mp3` : number === 4 ? "" : null,
    nuggetAudioUrl: number % 8 === 0 ? `r2://listq/${number}.mp3` : number === 3 ? "" : null,
    // Publish order is deliberately not number order: row 5 went out last, row
    // 30 first, rows 12 and 17 at the same moment, and row 2 has no date.
    publishedAt:
      number === 2 ? null
      : number === 5 ? new Date(Date.UTC(2026, 11, 20, 6, 0)).toISOString()
      : number === 30 ? new Date(Date.UTC(2026, 8, 1, 6, 0)).toISOString()
      : number === 12 || number === 17 ? new Date(Date.UTC(2026, 10, 1, 6, 12)).toISOString()
      : new Date(Date.UTC(2026, 10, 1, 6, number)).toISOString(),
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
    const { rows: page } = await findPublishedNuggetPage({ filters: { search: "Honest Scales", book: "Proverbs" }, sort: "oldest", offset: 0, limit: 5 });
    const card = mine(page)[0];
    expect(card.title).toBe("Honest Scales in Pricing");
    expect(card).not.toHaveProperty("details");
    expect(card).not.toHaveProperty("practicalActionPlan");
    expect(card.challenges).toEqual(["Integrity"]);
  });

  it("never returns a draft", async () => {
    // "profit" and "4" match rows 4, 14, 24, 34 and 40, and the drafts 41 to 45.
    const { rows: page } = await findPublishedNuggetPage({ filters: { search: "profit 4", book: "Proverbs" }, sort: "oldest", offset: 0, limit: 500 });
    expect(mine(page).map((row) => row.number)).toEqual([900004, 900014, 900024, 900034, 900040]);
  });

  const cases: Array<[string, NuggetListFilters]> = [
    ["a search by title", { search: "honest scales" }],
    ["a search by Scripture reference", { search: "nehemiah 2" }],
    ["a search by topic", { search: "stewardship" }],
    ["a search with a quote in it", { search: "o'brien" }],
    ["a search with % and _ in it (punctuation only separates words)", { search: "100% effort_" }],
    ["a search with punctuation between and after the words", { search: "Scales, abomination!" }],
    ["a search with an apostrophe and a hyphen", { search: "o'brien-effort" }],
    ["a word found only in the action plan", { search: "ledger weekly" }],
    ["a word found only in a challenge name", { search: "cash flow" }],
    ["only punctuation (no words, so everything)", { search: " ,;! ", book: "Nehemiah" }],
    ["a search in another case, with spaces around it", { search: "  HONEST scales  " }],
    ["a topic filter in another case", { topic: "INTEGRITY" }],
    ["a book filter", { book: "nehemiah" }],
    ["a Bible section filter", { bibleSection: "lq wisdom literature" }],
    ["Gold only", { gold: true }],
    ["non-Gold featured in a topic", { gold: false, featured: true, topic: "Integrity" }],
    ["nothing matching", { search: "zzz-no-such-nugget" }],
    ["two words found in different fields (title and Scripture text)", { search: "scales abomination" }],
    ["two words where one matches nothing", { search: "scales zzz-no-such-word" }],
    ["a word found only in the key principle", { search: "trust 23", book: "Proverbs" }],
    ["any of several topics, in any case", { topics: ["leadership", "PLANNING"], book: "Proverbs" }],
    ["one topic given both ways", { topic: "Integrity", topics: ["integrity"], book: "Proverbs" }],
    ["any of several books", { books: ["nehemiah", "PROVERBS"] }],
    ["a book known only from the stored name, under its usual spelling", { book: "Psalms" }],
    ["a book by the spelling stored on the row", { book: "psalm" }],
    ["a stored book name that the reference overrides (nothing)", { book: "LQ-Proverbs" }],
    ["a challenge", { challenge: "LQ Cash flow" }],
    ["a challenge together with a topic and a search", { challenge: "LQ Cash flow", topics: ["Stewardship", "Planning"], search: "diligence" }],
    ["a challenge spelt in another case (names are exact)", { challenge: "lq cash flow" }],
    ["a challenge nobody has", { challenge: "LQ No such challenge" }],
    ["specific Nuggets by slug, skipping a draft and an unknown one", { slugs: [`${PREFIX}teaching-2`, `${PREFIX}teaching-30`, `${PREFIX}teaching-44`, `${PREFIX}teaching-999`] }],
    ["specific Nuggets by id", { ids: [`${PREFIX}5`, `${PREFIX}6`, `${PREFIX}45`] }],
    ["an empty list of slugs (nothing, not everything)", { slugs: [] }],
    ["only Nuggets with a musical track", { hasMusic: true, books: ["Proverbs", "Nehemiah"] }],
    ["a word found only in the marketplace application", { search: "supplier negotiate" }],
    ["only Nuggets with a narration track", { hasAudio: true, books: ["Proverbs", "Nehemiah"] }],
  ];

  for (const [name, filters] of cases) {
    it(`agrees with the stand-in for ${name}`, async () => {
      for (const sort of ["oldest", "newest", "published-oldest", "published-newest", "title-asc", "title-desc"] as const) {
        const { real, stand } = await both({ ...filters }, sort, 0, 500);
        expect(mine(real.rows).map((row) => row.id)).toEqual(stand.rows.map((row) => row.id));
      }
    });
  }

  it("finds words whatever the punctuation, and in the action plan and challenge names", async () => {
    const found = async (search: string) =>
      mine((await findPublishedNuggetPage({ filters: { search }, sort: "oldest", offset: 0, limit: 500 })).rows).map((row) => row.number - 900000);
    expect(await found("scales, abomination")).toEqual([7]);
    expect(await found("Scales; (abomination)!")).toEqual([7]);
    expect(await found("ledger")).toEqual([22]);
    expect(await found("lq cash")).toEqual([5, 10, 15, 20, 25, 30, 35, 40]);
    // % and _ are not wildcards: "1_0" is the words "1" and "0", not "1, any character, 0".
    expect(await found("100%")).toEqual(await found("100"));
  });

  it("Newest and Oldest by publish date follow the date, not the number", async () => {
    const order = async (sort: NuggetListSort) =>
      mine((await findPublishedNuggetPage({ filters: {}, sort, offset: 0, limit: 500 })).rows).map((row) => row.number - 900000);

    const newest = await order("published-newest");
    expect(newest.slice(0, 3)).toEqual([5, 40, 39]);
    // The undated Nugget is last, and the earliest-published one just before it.
    expect(newest.slice(-2)).toEqual([30, 2]);

    const oldest = await order("published-oldest");
    expect(oldest.slice(0, 2)).toEqual([30, 1]);
    expect(oldest.slice(-2)).toEqual([5, 2]);
    // Published at the same moment: the lower number first, in both directions.
    expect(newest.indexOf(12)).toBeLessThan(newest.indexOf(17));
    expect(oldest.indexOf(12)).toBeLessThan(oldest.indexOf(17));

    // By number, nothing changed.
    expect((await order("newest")).slice(0, 2)).toEqual([40, 39]);
  });

  it("pages by publish date without gaps or repeats", async () => {
    const whole = await findPublishedNuggetPage({ filters: { bibleSection: "LQ Wisdom Literature" }, sort: "published-newest", offset: 0, limit: 500 });
    const seen: string[] = [];
    for (let offset = 0; offset < 42; offset += 6) {
      const page = await findPublishedNuggetPage({ filters: { bibleSection: "LQ Wisdom Literature" }, sort: "published-newest", offset, limit: 6 });
      seen.push(...page.rows.map((row) => row.id));
    }
    expect(seen).toEqual(whole.rows.map((row) => row.id));
  });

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
    const filters = { book: "Proverbs", search: "diligence" };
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
