import { memberSignals, rankForMember, type RankRow } from "./recommendations";

const row = (number: number, fields: Partial<RankRow> = {}): RankRow => ({
  id: `n-${number}`, number, publishedAt: `2026-11-${String(number).padStart(2, "0")}T06:00:00.000Z`,
  title: `Teaching ${number}`, topic: "General", tag: "general", keyPrinciple: "", marketplaceApplication: "",
  scriptureRef: "Proverbs 1:1", scriptureText: "", challenges: [], practicalActionPlan: [], ...fields,
});

const rows = [
  row(1, { topic: "Money & Stewardship", title: "Count the cost" }),
  row(2, { topic: "Leadership", keyPrinciple: "Hiring the right people matters" }),
  row(3, { topic: "Leadership", challenges: ["Cash flow in a slow season"] }),
  row(4, { topic: "Planning" }),
  row(5, { topic: "Planning", practicalActionPlan: ["Review your stewardship plan"] }),
  row(6),
];

describe("recommending Nuggets to a member", () => {
  it("recommends the newest when the member has told us nothing", () => {
    expect(rankForMember(rows, [], 3)).toEqual(["n-6", "n-5", "n-4"]);
  });

  it("recommends the newest when nothing matches", () => {
    expect(rankForMember(rows, [{ value: "Astronomy", weight: 4 }], 2)).toEqual(["n-6", "n-5"]);
  });

  it("puts a whole-phrase match ahead of a single-word match", () => {
    // Row 1 has the whole phrase; row 5 only has the word "stewardship".
    expect(rankForMember(rows, [{ value: "Money & Stewardship", weight: 3 }], 4)).toEqual(["n-1", "n-5"]);
  });

  it("reads challenges, the key principle and the action plan, not only the topic", () => {
    expect(rankForMember(rows, [{ value: "Cash flow in a slow season", weight: 4 }], 1)).toEqual(["n-3"]);
    expect(rankForMember(rows, [{ value: "hiring the right people", weight: 4 }], 1)).toEqual(["n-2"]);
  });

  it("weighs needs above interests above followed topics", () => {
    const signals = memberSignals({ wisdomNeeds: ["Planning"], interests: ["Leadership"] }, ["Money & Stewardship"]);
    expect(signals.map((signal) => signal.weight)).toEqual([4, 3, 2]);
    // Planning (5, 4) before Leadership (3, 2) before the followed topic (1); newest first within each.
    expect(rankForMember(rows, signals, 5)).toEqual(["n-5", "n-4", "n-3", "n-2", "n-1"]);
  });

  it("ignores blank signals and short filler words", () => {
    expect(rankForMember(rows, [{ value: "  ", weight: 4 }, { value: "the of and", weight: 4 }], 1)).toEqual(["n-6"]);
  });

  it("never returns more than asked for", () => {
    expect(rankForMember(rows, [{ value: "Leadership", weight: 3 }], 1)).toHaveLength(1);
  });

  it("gives the same answer as the website's own ranking did", () => {
    // The rule it was moved from, kept here as the reference.
    const web = (signals: Array<{ value: string; weight: number }>, limit: number) => {
      const text = (item: RankRow) => [item.title, item.topic, item.tag, item.keyPrinciple, item.marketplaceApplication, item.scriptureRef, item.scriptureText, ...(item.challenges ?? []), ...(item.practicalActionPlan ?? [])].filter(Boolean).join(" ").toLowerCase();
      const newest = (a: RankRow, b: RankRow) => (new Date(b.publishedAt!).getTime() - new Date(a.publishedAt!).getTime()) || b.number - a.number;
      const scored = rows.map((item) => {
        let score = 0;
        for (const signal of signals) {
          const value = signal.value.trim().toLowerCase();
          if (!value) continue;
          if (text(item).includes(value)) { score += signal.weight * 3; continue; }
          for (const word of value.split(/[\s&,/]+/).map((w) => w.trim()).filter((w) => w.length > 3)) if (text(item).includes(word)) score += signal.weight;
        }
        return { item, score };
      });
      const matches = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || newest(a.item, b.item)).slice(0, limit).map((s) => s.item.id);
      return matches.length ? matches : [...rows].sort(newest).slice(0, limit).map((r) => r.id);
    };
    for (const signals of [
      [{ value: "Leadership", weight: 3 }, { value: "stewardship plan", weight: 4 }],
      [{ value: "Cash flow / hiring", weight: 2 }],
      [{ value: "Planning & people", weight: 4 }, { value: "Money", weight: 3 }],
    ]) {
      expect(rankForMember(rows, signals, 4)).toEqual(web(signals, 4));
    }
  });
});
