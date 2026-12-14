import { eq } from "drizzle-orm";
import { z } from "zod";
import { NextRequest } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { isPasswordStrong } from "@/lib/auth/password-policy";
import { isSameOriginMutation } from "@/lib/security/csrf";
import { getDb } from "@/db";
import { rateLimit as rateLimitTable, user as userTable } from "@/db/schema";
import { privateJson, unauthorizedJson } from "@/lib/http/responses";
import { readBoundedJson } from "@/lib/http/request";

const mutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("profile"), name: z.string().trim().min(2).max(100) }),
  z.object({ action: z.literal("change-password"), currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128) }),
  z.object({ action: z.literal("revoke-session"), sessionId: z.string().min(1).max(200) }),
  z.object({ action: z.literal("revoke-others") }),
  z.object({ action: z.literal("revoke-all") }),
  z.object({ action: z.literal("delete-account"), currentPassword: z.string().min(1).max(128), confirmation: z.literal("DELETE") }),
]);

function forwardedHeaders(request: NextRequest) {
  const headers = new Headers({ "Content-Type": "application/json" });
  for (const name of ["cookie", "origin", "sec-fetch-site", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Forward only a server-configured trusted IP header, never arbitrary XFF.
  const trustedIpHeader = process.env.VERCEL === "1"
    ? "x-vercel-forwarded-for"
    : process.env.NODE_ENV === "production"
      ? process.env.BETTER_AUTH_IP_ADDRESS_HEADER?.trim().toLowerCase()
      : undefined;
  if (trustedIpHeader) {
    const clientIp = request.headers.get(trustedIpHeader);
    if (clientIp) headers.set(trustedIpHeader, clientIp);
  }
  return headers;
}

export async function GET() {
  const requestHeaders = await headers();
  let session;
  try { session = await auth.api.getSession({ headers: requestHeaders }); }
  catch { return privateJson({ error: "unavailable", message: "Account storage is temporarily unavailable." }, 503); }
  if (!session) return unauthorizedJson();
  const database = getDb();
  if (!database) return privateJson({ error: "unavailable", message: "Account storage is unavailable." }, 503);

  const [profile, sessions] = await Promise.all([
    database.select({ createdAt: userTable.createdAt }).from(userTable).where(eq(userTable.id, session.user.id)).limit(1),
    auth.api.listSessions({ headers: requestHeaders }),
  ]);
  if (!profile[0]) return unauthorizedJson();
  return privateJson({
    user: { name: session.user.name, email: session.user.email, createdAt: profile[0].createdAt.toISOString() },
    currentSessionId: session.session.id,
    sessions: sessions.map((item) => ({ id: item.id, createdAt: item.createdAt.toISOString(), updatedAt: item.updatedAt.toISOString(), expiresAt: item.expiresAt.toISOString(), current: item.id === session.session.id })),
  });
}

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return privateJson({ error: "forbidden", message: "The request origin could not be verified." }, 403);
  let session;
  try { session = await auth.api.getSession({ headers: request.headers }); }
  catch { return privateJson({ error: "unavailable", message: "Account storage is temporarily unavailable." }, 503); }
  if (!session) return unauthorizedJson();
  const body = await readBoundedJson(request);
  if (!body.ok) return privateJson({ error: body.reason, message: body.reason === "too_large" ? "Request body exceeds the allowed size." : "Request body must be valid JSON." }, body.reason === "too_large" ? 413 : 400);
  const parsed = mutationSchema.safeParse(body.value);
  if (!parsed.success) return privateJson({ error: "invalid_request", message: "Check the submitted account settings and try again." }, 400);
  const mutation = parsed.data;

  if (mutation.action === "profile") {
    const updated = await auth.handler(new Request(new URL("/api/auth/update-user", request.url), { method: "POST", headers: forwardedHeaders(request), body: JSON.stringify({ name: mutation.name }) }));
    return privateResponse(updated);
  }
  if (mutation.action === "change-password") {
    if (!isPasswordStrong(mutation.newPassword)) return privateJson({ error: "weak_password", message: "Choose a stronger password with 12 or more characters and at least three character types, or a long four-word passphrase." }, 400);
    const changed = await auth.handler(new Request(new URL("/api/auth/change-password", request.url), { method: "POST", headers: forwardedHeaders(request), body: JSON.stringify({ currentPassword: mutation.currentPassword, newPassword: mutation.newPassword, revokeOtherSessions: true }) }));
    return privateResponse(changed);
  }
  if (mutation.action === "revoke-session") {
    const headers = forwardedHeaders(request);
    const sessions = await auth.api.listSessions({ headers });
    const target = sessions.find((item) => item.id === mutation.sessionId);
    if (!target) return privateJson({ error: "not_found", message: "That session is no longer available." }, 404);
    const revoked = await auth.handler(new Request(new URL("/api/auth/revoke-session", request.url), { method: "POST", headers, body: JSON.stringify({ token: target.token }) }));
    return privateResponse(revoked);
  }
  if (mutation.action === "revoke-others" || mutation.action === "revoke-all") {
    const path = mutation.action === "revoke-others" ? "/revoke-other-sessions" : "/revoke-sessions";
    const revoked = await auth.handler(new Request(new URL(`/api/auth${path}`, request.url), { method: "POST", headers: forwardedHeaders(request), body: "{}" }));
    return privateResponse(revoked);
  }

  const deleted = await auth.handler(new Request(new URL("/api/auth/delete-user", request.url), { method: "POST", headers: forwardedHeaders(request), body: JSON.stringify({ password: mutation.currentPassword }) }));
  if (deleted.ok) {
    try { await getDb()?.delete(rateLimitTable).where(eq(rateLimitTable.key, `api:predict:${session.user.id}`)); }
    catch { /* Account deletion has already completed; stale throttling metadata is harmless. */ }
  }
  return privateResponse(deleted);
}

function privateResponse(response: Response) {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  headers.set("Pragma", "no-cache");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
