import { ForbiddenException } from "@nestjs/common";
import { NuggetsService } from "./nuggets.service";
import { nuggetTeaserExcerpt, publicPreviewIds } from "./nugget-access";

type Row = Record<string, any>;

const longTeaching = "Stewardship begins with honest measures. ".repeat(40).trim();

function nugget(number: number, overrides: Row = {}): Row {
  return {
    id: `nugget-${number}`,
    slug: `teaching-${number}`,
    number,
    title: `Teaching ${number}`,
    topic: "Leadership",
    tag: "leadership",
    scriptureRef: "Proverbs 11:1",
    scriptureText: "A false balance is abomination to the Lord.",
    image: "/cover.png",
    keyPrinciple: longTeaching,
    details: "Full biblical context and teaching.",
    marketplaceApplication: "Apply honest measures to pricing.",
    practicalActionPlan: ["Audit your pricing."],
    duration: "5 min",
    isGold: false,
    book: "Proverbs",
    bibleSection: "Wisdom Literature",
    challenges: ["Integrity"],
    status: "published",
    featured: false,
    audioUrl: "https://cdn.example/song.mp3",
    nuggetAudioUrl: "https://cdn.example/narration.mp3",
    publishedAt: `2026-11-${String(number).padStart(2, "0")}T06:00:00.000Z`,
    ...overrides,
  };
}

const freeMember = {
  id: 1, role: "user", adminRole: null, accountStatus: "active", membershipTier: "free",
  subscriptionPlan: "free", subscriptionStatus: "inactive", subscriptionExpiresAt: null,
};
const premiumMember = {
  id: 2, role: "user", adminRole: null, accountStatus: "active", membershipTier: "premium",
  subscriptionPlan: "premium-monthly", subscriptionStatus: "active", subscriptionExpiresAt: "2099-12-31T00:00:00.000Z",
};

const state = {
  nuggets: [] as Row[],
  users: [freeMember, premiumMember] as Row[],
  maxNuggets: 5,
  session: null as Row | null,
  grants: [] as Row[],
};

// The list is read through nugget-list.query; here it runs over the rows above.
// nugget-list.query.db.spec.ts checks this stand-in against the real queries.
jest.mock("./nugget-list.query", () =>
  jest.requireActual("./nugget-list.query.fake").fakeNuggetListQuery(() => state.nuggets),
);

jest.mock("../prisma/db", () => {
  type Plan = { statement: string; args: unknown[] };
  function sql(strings: TemplateStringsArray, ...args: unknown[]) {
    const statement = strings.join("?");
    return {
      affectedCount: () => ({ build: (): Plan => ({ statement, args }) }),
      returnsRow: () => ({ build: (): Plan => ({ statement, args }) }),
    };
  }
  const table = (rows: () => Row[]) => ({
    all: async () => rows(),
    where: (filter: Row) => {
      const matches = () => rows().filter(row => Object.entries(filter).every(([key, value]) => row[key] === value));
      return { all: async () => matches(), first: async () => matches()[0] ?? null };
    },
  });
  async function query(plan: Plan) {
    if (plan.statement.includes('FROM "Nugget"'))
      return state.nuggets.filter(row => row.status === "published").map(({ id, number, isGold, publishedAt }) => ({ id, number, isGold, publishedAt }));
    if (plan.statement.includes('FROM "SubscriptionAccessPolicy"'))
      return [{ maxNuggets: state.maxNuggets, accessDurationHours: 24, quotaWindowHours: 24 }];
    if (plan.statement.includes('FROM "NuggetAccessGrant"')) {
      // The selection count asks only for grants made in the current allowance period.
      if (plan.statement.includes('"openedAt" >=')) {
        const since = Date.parse(String(plan.args[1]));
        return state.grants.filter(grant => Date.parse(String(grant.openedAt)) >= since);
      }
      return state.grants;
    }
    if (plan.statement.includes('FROM "NuggetAccessSession"')) return state.session ? [state.session] : [];
    return [];
  }
  async function execute(plan: Plan) {
    if (plan.statement.includes('INSERT INTO "NuggetAccessSession"')) {
      state.session = { startedAt: String(plan.args[1]), expiresAt: String(plan.args[2]) };
      return { affectedRows: 1 };
    }
    if (plan.statement.includes('INSERT INTO "NuggetAccessGrant"')) {
      state.grants.push({ nuggetId: String(plan.args[1]), openedAt: String(plan.args[2]), expiresAt: String(plan.args[3]) });
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }
  return {
    db: {
      raw: { sql },
      runtime: () => ({ query, execute }),
      // A selection is counted and recorded inside one transaction.
      transaction: async (work: (tx: { query: typeof query; execute: typeof execute }) => unknown) => work({ query, execute }),
      orm: {
        public: {
          Nugget: table(() => state.nuggets),
          User: table(() => state.users),
          BillingTransaction: table(() => []),
        },
      },
    },
  };
});

const topups = {
  getRedeemedIds: async () => new Set<string>(),
  getWallet: async () => null,
  redeem: jest.fn(),
};

function service() {
  return new NuggetsService(topups as any);
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ForbiddenException);
    return (error as ForbiddenException).getResponse() as Row;
  }
  throw new Error("Expected the request to be refused");
}

beforeEach(() => {
  // Nuggets 1-5 are free to read by rule; 6 is Gold and also the newest.
  state.nuggets = [nugget(1), nugget(2), nugget(3), nugget(4), nugget(5), nugget(6, { isGold: true })];
  state.maxNuggets = 5;
  state.session = null;
  state.grants = [];
  topups.redeem.mockReset();
});

describe("public preview selection", () => {
  it("takes the three newest non-Gold Nuggets and never a Gold one", () => {
    expect([...publicPreviewIds(state.nuggets as any)]).toEqual(["nugget-5", "nugget-4", "nugget-3"]);
  });
  it("breaks publishing-time ties with the Nugget number", () => {
    const sameDay = [1, 2, 3, 4].map(number => nugget(number, { publishedAt: "2026-11-01T06:00:00.000Z" }));
    expect([...publicPreviewIds(sameDay as any)]).toEqual(["nugget-4", "nugget-3", "nugget-2"]);
  });
});

describe("card teaser", () => {
  it("is short plain text with formatting removed", () => {
    const teaser = nuggetTeaserExcerpt(`<p><strong>Honest</strong> measures.</p>\n\n## Heading\n**Bold** text ${longTeaching}`);
    expect(teaser.startsWith("Honest measures. Heading Bold text")).toBe(true);
    expect(teaser).not.toMatch(/[<>*#]/);
    expect(teaser.length).toBeLessThanOrEqual(221);
  });
});

describe("guest access is decided by the API", () => {
  it("lists full preview text only for the public previews", async () => {
    const { data, access } = await service().getPublishedNuggets({ limit: "100" });
    const bySlug = new Map(data.map((item: Row) => [item.slug, item]));

    expect(access.premium).toBe(false);
    for (const slug of ["teaching-3", "teaching-4", "teaching-5"]) {
      const preview = bySlug.get(slug)!;
      expect(preview.locked).toBe(false);
      expect(preview.scriptureText).not.toBe("");
      expect(preview.nuggetAudioUrl).not.toBeNull();
      // The Reader stays Premium even on a preview.
      expect(preview.details).toBe("");
      expect(preview.practicalActionPlan).toEqual([]);
    }
    for (const slug of ["teaching-1", "teaching-2"]) {
      const teaser = bySlug.get(slug)!;
      expect(teaser).toMatchObject({
        locked: true, accessLocked: true, accessAvailable: false, accessReason: "ACCOUNT_REQUIRED",
        scriptureText: "", details: "", marketplaceApplication: "", practicalActionPlan: [],
        audioUrl: null, nuggetAudioUrl: null,
      });
      expect(teaser.keyPrinciple.length).toBeLessThanOrEqual(221);
      expect(teaser.title).toBe(slug === "teaching-1" ? "Teaching 1" : "Teaching 2");
    }
    expect(bySlug.get("teaching-6")).toMatchObject({
      locked: true, accessReason: "PREMIUM_REQUIRED", scriptureText: "", keyPrinciple: "", audioUrl: null,
    });
  });

  it("opens a public preview without the Reader fields", async () => {
    const preview = await service().getNuggetBySlug("teaching-5") as Row;
    expect(preview.keyPrinciple).toBe(longTeaching);
    expect(preview.details).toBe("");
    expect(preview.practicalActionPlan).toEqual([]);
  });

  it("refuses every other Nugget with a reason the website can act on", async () => {
    expect((await rejection(service().getNuggetBySlug("teaching-1"))).code).toBe("ACCOUNT_REQUIRED");
    expect((await rejection(service().getNuggetBySlug("teaching-6"))).code).toBe("PREMIUM_REQUIRED");
  });
});

describe("free member monthly allowance", () => {
  it("does not spend the allowance on a public preview", async () => {
    await service().getNuggetBySlug("teaching-5", freeMember.id);
    expect(state.grants).toHaveLength(0);
  });

  it("opens allowance Nuggets without the Reader fields, then stops at the plan limit", async () => {
    state.maxNuggets = 2;
    const opened = await service().getNuggetBySlug("teaching-1", freeMember.id) as Row;
    expect(opened.scriptureText).not.toBe("");
    expect(opened.details).toBe("");
    expect(opened.practicalActionPlan).toEqual([]);

    await service().getNuggetBySlug("teaching-2", freeMember.id);
    expect(state.grants.map(grant => grant.nuggetId)).toEqual(["nugget-1", "nugget-2"]);

    // A third selection needs a different published non-preview Nugget.
    state.nuggets.push(nugget(7, { publishedAt: "2026-10-01T06:00:00.000Z" }));
    expect((await rejection(service().getNuggetBySlug("teaching-7", freeMember.id))).code).toBe("NUGGET_QUOTA_REACHED");
    // Previews remain readable at the limit, and Gold remains Premium.
    await expect(service().getNuggetBySlug("teaching-4", freeMember.id)).resolves.toBeDefined();
    expect((await rejection(service().getNuggetBySlug("teaching-6", freeMember.id))).code).toBe("PREMIUM_REQUIRED");
    expect(topups.redeem).not.toHaveBeenCalled();
  });

  it("marks the member's list with previews open and the rest ready to select", async () => {
    const { data, access } = await service().getPublishedNuggets({ limit: "100" }, freeMember.id);
    const bySlug = new Map(data.map((item: Row) => [item.slug, item]));
    expect(access).toMatchObject({ premium: false, maxNuggets: 5, used: 0 });
    expect(bySlug.get("teaching-5")).toMatchObject({ locked: false, accessLocked: false });
    expect(bySlug.get("teaching-1")).toMatchObject({ locked: true, accessAvailable: true, accessReason: "OPEN_TO_START", scriptureText: "" });
    expect(bySlug.get("teaching-6")).toMatchObject({ locked: true, accessReason: "PREMIUM_REQUIRED" });
  });
});

describe("Premium members are unchanged", () => {
  it("receive the full teaching, including Gold", async () => {
    const opened = await service().getNuggetBySlug("teaching-6", premiumMember.id) as Row;
    expect(opened.details).toBe("Full biblical context and teaching.");
    expect(opened.practicalActionPlan).toEqual(["Audit your pricing."]);
    expect(opened.previewOnly).toBeUndefined();
    // Their selection still uses the monthly allowance exactly as before.
    expect(state.grants.map(grant => grant.nuggetId)).toEqual(["nugget-6"]);
  });
});

describe("A refused Nugget still says what it is", () => {
  const refusal = async (slug: string, userId?: number) =>
    service().getNuggetBySlug(slug, userId).then(
      () => { throw new Error("expected a refusal"); },
      (error: { getStatus: () => number; getResponse: () => Row }) => ({ status: error.getStatus(), body: error.getResponse() }),
    );

  it("gives a guest the title, scripture reference and a short teaser, and nothing more", async () => {
    const { status, body } = await refusal("teaching-1");
    expect(status).toBe(403);
    expect(body.code).toBe("ACCOUNT_REQUIRED");
    expect(body.nugget).toMatchObject({ slug: "teaching-1", number: 1, isGold: false });
    expect(typeof body.nugget.title).toBe("string");
    expect(body.nugget.teaser.length).toBeLessThanOrEqual(221);
    for (const field of ["details", "practicalActionPlan", "scriptureText", "marketplaceApplication", "audioUrl", "nuggetAudioUrl"]) {
      expect(body.nugget).not.toHaveProperty(field);
    }
  });

  it("does the same for a Gold Nugget a free member cannot open", async () => {
    const { body } = await refusal("teaching-6", freeMember.id);
    expect(body.code).toBe("PREMIUM_REQUIRED");
    expect(body.nugget).toMatchObject({ slug: "teaching-6", isGold: true });
    expect(body.nugget).not.toHaveProperty("details");
  });
});

describe("the list is paged and searched by the database, and carries cards only", () => {
  it("gives a Premium member cards without the teaching text; the single Nugget still has it", async () => {
    const { data, access } = await service().getPublishedNuggets({ limit: "100" }, premiumMember.id);
    expect(access.premium).toBe(true);
    expect(data).toHaveLength(6);
    for (const item of data as Row[]) {
      expect(item.details).toBe("");
      expect(item.practicalActionPlan).toEqual([]);
      expect(item.title).not.toBe("");
    }
    const opened = await service().getNuggetBySlug("teaching-2", premiumMember.id) as Row;
    expect(opened.details).toBe("Full biblical context and teaching.");
  });

  it("returns only the requested page, with the full count", async () => {
    const first = await service().getPublishedNuggets({ limit: "4", page: "1" });
    const second = await service().getPublishedNuggets({ limit: "4", page: "2" });
    expect(first.data.map((item: Row) => item.number)).toEqual([1, 2, 3, 4]);
    expect(second.data.map((item: Row) => item.number)).toEqual([5, 6]);
    expect(first.pagination).toMatchObject({ page: 1, limit: 4, total: 6, totalPages: 2, hasNextPage: true, hasPreviousPage: false });
    expect(second.pagination).toMatchObject({ page: 2, hasNextPage: false, hasPreviousPage: true });
  });

  it("can lead a guest's page with the Nuggets they may open", async () => {
    const { data } = await service().getPublishedNuggets({ limit: "4", previewFirst: "true" });
    expect(data.map((item: Row) => [item.number, item.locked])).toEqual([[3, false], [4, false], [5, false], [1, true]]);
    // Without the flag the order is unchanged.
    const plain = await service().getPublishedNuggets({ limit: "4" });
    expect(plain.data.map((item: Row) => item.number)).toEqual([1, 2, 3, 4]);
  });

  it("searches titles and filters by Gold in the query, not on the redacted page", async () => {
    state.nuggets[1].title = "Honest Scales in Pricing";
    const found = await service().getPublishedNuggets({ search: "honest scales", limit: "100" });
    expect(found.data.map((item: Row) => item.slug)).toEqual(["teaching-2"]);
    expect(found.pagination.total).toBe(1);
    const gold = await service().getPublishedNuggets({ gold: "true", limit: "100" });
    expect(gold.data.map((item: Row) => item.slug)).toEqual(["teaching-6"]);
  });

  it("caps a page at 500 cards", async () => {
    const { pagination } = await service().getPublishedNuggets({ limit: "5000" });
    expect(pagination.limit).toBe(500);
  });
});
