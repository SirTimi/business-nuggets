/**
 * When a failed email is worth sending again.
 *
 * Only when the message certainly was not handed over: the mail server could
 * not be reached, or it answered "not now". A failure part-way through a
 * conversation is not retried, because the server may already have accepted
 * the message and a second attempt would deliver it twice.
 *
 * Why this exists: on 1 January 2027 the first live payment's receipt was lost
 * to a single "Connection timeout". The same server answered every check
 * afterwards. One attempt was all the message got.
 */
type MailError = {
  code?: string;
  originalCode?: string;
  message?: string;
  responseCode?: number;
  /** nodemailer says which of its timeouts fired. */
  timeoutType?: string;
};

/** Node's codes for "the connection was never made". */
const NEVER_CONNECTED = new Set(["ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "EAI_AGAIN", "ENOTFOUND"]);

export function isTemporaryMailFailure(error: unknown): boolean {
  const failure = (error ?? {}) as MailError;

  // The server replied with a 4xx: it has not taken the message and asks to be tried later.
  if (typeof failure.responseCode === "number") {
    return failure.responseCode >= 400 && failure.responseCode < 500;
  }

  // Timed out while connecting or waiting for the greeting. SOCKET_TIMEOUT ("Timeout") is
  // a connection that went quiet mid-conversation, which is not safe to repeat.
  if (failure.code === "ETIMEDOUT") {
    if (failure.timeoutType) return failure.timeoutType === "CONNECT_TIMEOUT" || failure.timeoutType === "GREETING_TIMEOUT";
    return /^(Connection timeout|Greeting never received)/.test(failure.message ?? "");
  }

  if (failure.code === "EDNS") return true;

  return NEVER_CONNECTED.has(failure.originalCode ?? "") || NEVER_CONNECTED.has(failure.code ?? "");
}

/** Waits before the second and third attempts. Short: a member may be waiting on the page. */
export const MAIL_RETRY_DELAYS_MS = [1_000, 3_000];

export async function sendWithRetries<T>(
  send: () => Promise<T>,
  options: {
    delaysMs?: readonly number[];
    sleep?: (ms: number) => Promise<void>;
    onRetry?: (error: unknown, attempt: number) => void;
  } = {},
): Promise<T> {
  const delays = options.delaysMs ?? MAIL_RETRY_DELAYS_MS;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  for (let attempt = 1; ; attempt += 1) {
    try {
      return await send();
    } catch (error) {
      const delay = delays[attempt - 1];
      if (delay === undefined || !isTemporaryMailFailure(error)) throw error;
      options.onRetry?.(error, attempt);
      await sleep(delay);
    }
  }
}
