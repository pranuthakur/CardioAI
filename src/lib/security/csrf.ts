import { NextRequest } from "next/server";

/**
 * CSRF guard for cookie-authenticated, state-changing endpoints.
 *
 * Strategy: require a same-origin signal. Browsers send `Origin` on
 * cross-site POST/DELETE; `Sec-Fetch-Site` provides a fallback. Requests
 * with neither header (e.g., curl, server-to-server) are rejected for
 * cookie-authenticated mutations — callers can still use explicit
 * non-cookie auth in future.
 */
export function isSameOriginMutation(request: NextRequest | Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite) {
    return secFetchSite === "same-origin" || secFetchSite === "none";
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === request.headers.get("host");
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === request.headers.get("host");
    } catch {
      return false;
    }
  }

  return false;
}
