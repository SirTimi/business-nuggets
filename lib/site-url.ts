/** The public address of the website, without a trailing slash. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://businessnuggets.com.ng"
).replace(/\/$/, "");
