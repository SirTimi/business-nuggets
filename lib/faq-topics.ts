/**
 * The FAQ page's questions are written in Admin as one flat list. The page
 * shows them under six topics, so each question is filed by what its title
 * asks about.
 *
 * shortcut: filed by words in the title, first match wins; a question that
 * matches nothing lands in "Getting started". Give questions a topic field in
 * Admin if the owner wants to file them by hand.
 */
export type Faq = { id: string; title: string; body: string };
export type FaqTopic = { name: string; questions: Faq[] };

const topics: ReadonlyArray<readonly [name: string, asks: RegExp | null]> = [
  ["Getting started", null],
  ["Using the library", /\bfind\b|\bsearch|already read/i],
  ["Membership & billing", /\bplans?\b|membership|\bcost|\bpay|renew|cancel|subscription/i],
  ["Unlocks & top-ups", /unlock|top[- ]?up|allowance|reread|credit/i],
  ["Account support", /sign in|log ?in|password|account|missing|have paid/i],
  ["Audio & books", /audio|listen|\bbook|volume/i],
];
// Most specific first: "does my membership include audio" is about audio, "I have paid but my top-up is missing" is account support.
const order = ["Audio & books", "Account support", "Unlocks & top-ups", "Membership & billing", "Using the library"];

export function topicOf(title: string): string {
  return order.find(name => topics.find(topic => topic[0] === name)?.[1]?.test(title)) ?? "Getting started";
}

/** Every topic that has a question, in the page's fixed order, each with its questions in Admin order. */
export function faqTopics(questions: readonly Faq[]): FaqTopic[] {
  return topics
    .map(([name]) => ({ name, questions: questions.filter(question => topicOf(question.title) === name) }))
    .filter(topic => topic.questions.length > 0);
}

/**
 * The three questions the Contact page offers before someone writes in: the
 * one about signing in, then how to find things in the library.
 */
export function contactAnswers(questions: readonly Faq[]): Faq[] {
  const signIn = questions.find(question => /sign in|log ?in|password/i.test(question.title));
  const finding = questions.filter(question => topicOf(question.title) === "Using the library" && question !== signIn);
  const picked = [signIn, ...finding].filter((question): question is Faq => Boolean(question));
  return [...picked, ...questions.filter(question => !picked.includes(question))].slice(0, 3);
}
