/**
 * Hide imported hierarchy identifiers from visible Topic labels only.
 * This MUST NOT be applied to stored topic names, matching, filter values,
 * followed-topic identifiers, or URL slugs.
 *
 * Examples: "B01T01 Business Calling and Purpose" -> "Business Calling and Purpose"
 */
export function displayTopicName(name: string): string {
  const cleaned = name.replace(
    /^\s*B\d{2,3}T\d{2,3}(?:\s*[-–—:.)]\s*|\s+)(?=\S)/i,
    "",
  ).replace(/^\s*\d{1,4}(?:[.)](?:\s+|(?=[A-Za-z]))|\s*[-–—:]\s*|(?<=\b0\d)\s+)(?=\S)/, "").trim();
  return cleaned || name;
}

/**
 * Topic names grouped by how they read. The same topic can sit under more than
 * one business category with a different code ("B01T03 Discernment in
 * Business", "B05T02 Discernment in Business"); a reader sees one name, so a
 * picker offers it once and the choice covers every coded form.
 */
export function groupTopicsByDisplayName(names: readonly string[]): Array<{ label: string; names: string[] }> {
  const groups = new Map<string, { label: string; names: string[] }>();
  for (const name of names) {
    const label = displayTopicName(name);
    const key = label.trim().toLowerCase();
    const group = groups.get(key);
    if (group) {
      if (!group.names.includes(name)) group.names.push(name);
    } else {
      groups.set(key, { label, names: [name] });
    }
  }
  return [...groups.values()];
}

/**
 * The line under a challenge's name. Many challenges are questions ("Which part
 * of my work...?"); slotting one into a sentence gave "related to Which part
 * of my work...?." and, lower-cased, "when i believe". A question is answered,
 * anything else is named as written.
 */
export function challengeBlurb(name: string): string {
  const challenge = name.trim();
  return challenge.endsWith("?")
    ? "What Scripture says to someone in business asking this."
    : `Biblical wisdom and practical principles for: ${challenge}.`;
}

/** Imported topics all carry "Thematic part of <category> covering <topic>." That is a filing note, not a description. */
export function isTemplateTopicDescription(description?: string | null): boolean {
  return /^thematic part of /i.test(description?.trim() ?? "");
}
