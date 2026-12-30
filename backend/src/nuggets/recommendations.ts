/*
 * Which Nuggets to recommend to a member.
 *
 * This is the website's ranking (lib/personalization.ts), moved here so the
 * website no longer downloads every Nugget to pick four of them. A member's
 * onboarding answers and followed topics are matched against each Nugget's
 * text; the best matches win, newest first on a tie. With nothing to go on,
 * or no match at all, the newest Nuggets are recommended.
 */

export type RankSignal = { value: string; weight: number };

export type RankRow = {
  id: string;
  number: number;
  publishedAt: string | null;
  title: string;
  topic: string;
  tag: string;
  keyPrinciple: string;
  marketplaceApplication: string;
  scriptureRef: string;
  scriptureText: string;
  challenges: string[] | null;
  practicalActionPlan: string[] | null;
};

/** What a member told us, heaviest first: needs, then interests, then followed topics. */
export function memberSignals(member: { wisdomNeeds?: readonly string[] | null; interests?: readonly string[] | null }, followedTopics: readonly string[]): RankSignal[] {
  return [
    ...(member.wisdomNeeds ?? []).map((value) => ({ value, weight: 4 })),
    ...(member.interests ?? []).map((value) => ({ value, weight: 3 })),
    ...followedTopics.map((value) => ({ value, weight: 2 })),
  ];
}

function searchableText(row: RankRow) {
  return [
    row.title,
    row.topic,
    row.tag,
    row.keyPrinciple,
    row.marketplaceApplication,
    row.scriptureRef,
    row.scriptureText,
    ...(row.challenges ?? []),
    ...(row.practicalActionPlan ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function newestFirst(a: RankRow, b: RankRow) {
  const aTime = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
  const bTime = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
  if (aTime !== bTime) return bTime - aTime;
  return b.number - a.number;
}

/** The ids of the Nuggets to recommend, best first. */
export function rankForMember(rows: RankRow[], signals: RankSignal[], limit = 4): string[] {
  const newest = () => [...rows].sort(newestFirst).slice(0, limit).map((row) => row.id);

  if (signals.length === 0) return newest();

  const scored = rows.map((row) => {
    const searchable = searchableText(row);
    let score = 0;

    for (const signal of signals) {
      const value = String(signal.value ?? "").trim().toLowerCase();
      if (!value) continue;

      // The whole phrase counts three times as much as its separate words.
      if (searchable.includes(value)) {
        score += signal.weight * 3;
        continue;
      }

      const words = value
        .split(/[\s&,/]+/)
        .map((word) => word.trim())
        .filter((word) => word.length > 3);

      for (const word of words) {
        if (searchable.includes(word)) score += signal.weight;
      }
    }

    return { row, score };
  });

  const matches = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || newestFirst(a.row, b.row))
    .slice(0, limit)
    .map((item) => item.row.id);

  return matches.length > 0 ? matches : newest();
}
