/*
  Which refused requests are worth an audit row.

  The audit interceptor only sees requests that got past the guards, so a
  request refused by a guard (not signed in, session ended, no permission,
  address not on the allow-list) used to leave no trace at all.

  Recorded:
    - 403 on any admin route: someone signed in, or coming from an address
      that is not allowed, tried something they may not do.
    - 401 on an admin route that changes something, when a token was sent:
      an expired, revoked or forged session tried to make a change.

  Not recorded: 401s with no token (crawlers and scanners poking at /admin),
  and 401s on page loads, which is what an admin's own expired session
  produces a handful of at a time.
*/

/*
  Set on a request by the audit interceptor once it has written that
  request's row. The filter then leaves it alone, so one request never gets
  two rows.
*/
export const AUDIT_RECORDED = "bnAuditRecorded";

const ADMIN_PREFIXES = ["/admin", "/admin-imports"];
const WRITES = ["POST", "PUT", "PATCH", "DELETE"];

export function isAdminPath(rawPath: string): boolean {
  const path = (rawPath.split("?")[0] || "/").toLowerCase();
  return ADMIN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function shouldRecordDenied(input: {
  method: string;
  path: string;
  status: number;
  tokenSent: boolean;
}): boolean {
  if (!isAdminPath(input.path)) return false;
  if (input.status === 403) return true;
  if (input.status === 401) return input.tokenSent && WRITES.includes(input.method.toUpperCase());
  return false;
}

export function deniedAction(status: number): string {
  return status === 403 ? "Denied: not allowed" : "Denied: session not valid";
}
