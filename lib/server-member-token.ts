import {
  cookies,
  headers,
} from "next/headers";

import {
  MEMBER_TOKEN_COOKIE_NAME,
} from "@/lib/auth-cookie";

import {
  visitorHeaders,
} from "@/lib/client-ip";

export async function getServerMemberToken() {
  const store =
    await cookies();

  return (
    store.get(
      MEMBER_TOKEN_COOKIE_NAME,
    )?.value ??
    null
  );
}

/*
 * Pass the result to server-side API calls so the API rate-limits the
 * visitor instead of this web server (see lib/client-ip.ts).
 */
export async function getServerVisitorHeaders() {
  return visitorHeaders(
    await headers(),
  );
}
