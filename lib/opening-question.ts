/** Splits an introduction that opens with a question, so the page can set the question large. */
export function openingQuestion(introduction: string): { question: string; rest: string } {
  const match = /^\s*([^.!?\n]+\?)\s+(\S[\s\S]*)$/.exec(introduction);
  return match ? { question: match[1], rest: match[2] } : { question: "", rest: introduction };
}
