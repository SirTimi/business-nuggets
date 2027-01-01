import { isTemporaryMailFailure, sendWithRetries, MAIL_RETRY_DELAYS_MS } from "./delivery-retry";

const failure = (fields: Record<string, unknown>) => Object.assign(new Error(String(fields.message ?? "failed")), fields);
// What nodemailer raised in production on 1 January 2027.
const connectionTimeout = () => failure({ message: "Connection timeout", code: "ETIMEDOUT", command: "CONN", timeoutType: "CONNECT_TIMEOUT" });

describe("which mail failures are tried again", () => {
  it("the server could not be reached", () => {
    expect(isTemporaryMailFailure(connectionTimeout())).toBe(true);
    expect(isTemporaryMailFailure(failure({ message: "Greeting never received", code: "ETIMEDOUT", timeoutType: "GREETING_TIMEOUT" }))).toBe(true);
    expect(isTemporaryMailFailure(failure({ message: "Connection timeout", code: "ETIMEDOUT" }))).toBe(true);
    expect(isTemporaryMailFailure(failure({ code: "EDNS" }))).toBe(true);
    expect(isTemporaryMailFailure(failure({ code: "ESOCKET", originalCode: "ECONNREFUSED" }))).toBe(true);
    expect(isTemporaryMailFailure(failure({ code: "ESOCKET", originalCode: "EHOSTUNREACH" }))).toBe(true);
  });

  it("the server said not now", () => {
    expect(isTemporaryMailFailure(failure({ code: "EENVELOPE", responseCode: 451 }))).toBe(true);
    expect(isTemporaryMailFailure(failure({ code: "ECONNECTION", responseCode: 421 }))).toBe(true);
  });

  it("not a refusal that will not change", () => {
    expect(isTemporaryMailFailure(failure({ code: "EAUTH", responseCode: 535 }))).toBe(false);
    expect(isTemporaryMailFailure(failure({ code: "EENVELOPE", responseCode: 550 }))).toBe(false);
  });

  it("not a failure after the conversation began, when the message may already be accepted", () => {
    expect(isTemporaryMailFailure(failure({ message: "Timeout", code: "ETIMEDOUT", timeoutType: "SOCKET_TIMEOUT" }))).toBe(false);
    expect(isTemporaryMailFailure(failure({ message: "Timeout", code: "ETIMEDOUT" }))).toBe(false);
    expect(isTemporaryMailFailure(failure({ message: "Server closed the connection", code: "ECONNECTION" }))).toBe(false);
    expect(isTemporaryMailFailure(failure({ code: "ESOCKET", originalCode: "ECONNRESET" }))).toBe(false);
    expect(isTemporaryMailFailure(new Error("anything else"))).toBe(false);
    expect(isTemporaryMailFailure(undefined)).toBe(false);
  });
});

describe("sending with retries", () => {
  const noWait = { sleep: async () => undefined };

  it("a receipt that times out once is delivered on the second attempt", async () => {
    const send = jest.fn().mockRejectedValueOnce(connectionTimeout()).mockResolvedValueOnce("sent");
    const waits: number[] = [];
    const retries: number[] = [];
    await expect(sendWithRetries(send, { sleep: async (ms) => void waits.push(ms), onRetry: (_e, attempt) => retries.push(attempt) })).resolves.toBe("sent");
    expect(send).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([MAIL_RETRY_DELAYS_MS[0]]);
    expect(retries).toEqual([1]);
  });

  it("gives up after three attempts and reports the last failure", async () => {
    const send = jest.fn().mockRejectedValue(connectionTimeout());
    await expect(sendWithRetries(send, noWait)).rejects.toThrow("Connection timeout");
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("does not repeat a send the server may have accepted, or one it will always refuse", async () => {
    for (const error of [failure({ message: "Timeout", code: "ETIMEDOUT" }), failure({ code: "EAUTH", responseCode: 535 })]) {
      const send = jest.fn().mockRejectedValue(error);
      await expect(sendWithRetries(send, noWait)).rejects.toBe(error);
      expect(send).toHaveBeenCalledTimes(1);
    }
  });

  it("the whole wait is short enough for a member watching the payment page", () => {
    expect(MAIL_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(5_000);
  });
});
