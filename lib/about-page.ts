/**
 * The About page's text is written in Admin. These two read layout cues out of
 * that text, so the page follows an edit instead of holding its own copy.
 */

/**
 * The topics named in a sentence like "Explore themes such as leadership,
 * integrity, stewardship, planning and diligence." They become the list beside
 * that section. No such sentence, no list.
 */
export function topicsNamedIn(body: string): string[] {
  const named = /\bsuch as\s+([^.]+)\./i.exec(body)?.[1];
  if (!named) return [];
  return named
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/)
    .map(topic => topic.trim())
    .filter(topic => topic && topic.length <= 30)
    .map(topic => topic[0].toUpperCase() + topic.slice(1));
}

/**
 * A short last line on its own ("Explore Library") is the section's link text,
 * not part of the paragraph.
 */
export function closingLink(body: string): { text: string; link: string } {
  const match = /^([\s\S]*\S)\s*\n\s*([^\n.!?]{3,40})\s*$/.exec(body);
  return match ? { text: match[1], link: match[2].trim() } : { text: body, link: "" };
}
