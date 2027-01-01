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
