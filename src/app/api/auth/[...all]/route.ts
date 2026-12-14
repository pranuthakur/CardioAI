import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth/auth";
import { isSameOriginMutation } from "@/lib/security/csrf";
import { readBoundedJson } from "@/lib/http/request";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimit } from "@/db/schema";
import { isPasswordRecoveryEmailEnabled } from "@/lib/email/password-reset";

const handlers = toNextJsHandler(auth);
export const GET = handlers.GET;

function rejectCrossOrigin(request: Request) {
  return !isSameOriginMutation(request)
    ? Response.json({ error: "forbidden", message: "Cross-origin authentication request rejected." }, { status: 403 })
    : null;
}

function clearLegacyAssessmentCookie(response: Response) {
  const headers = new Headers(response.headers);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  headers.append(
    "Set-Cookie",
    `cardioai_sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function handleMutation(request: Request, handler: (request: Request) => Promise<Response>) {
  const rejected = rejectCrossOrigin(request);
  if (rejected) return rejected;
  if (new URL(request.url).pathname.endsWith("/request-password-reset") && !isPasswordRecoveryEmailEnabled()) {
    return Response.json(
      { error: "password_recovery_unavailable", message: "Password recovery email is currently unavailable." },
      { status: 503, headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate" } }
    );
  }
  let deletingUserId: string | undefined;
  if (new URL(request.url).pathname.endsWith("/delete-user")) {
    try { deletingUserId = (await auth.api.getSession({ headers: request.headers }))?.user.id; }
    catch { /* Do not propagate auth/database details into route logs. */ }
  }
  const parsed = request.body === null ? { ok: true as const, value: {} } : await readBoundedJson(request);
  if (!parsed.ok) {
    return Response.json(
      { error: parsed.reason, message: parsed.reason === "too_large" ? "Request body exceeds the allowed size." : "Request body must be valid JSON." },
      { status: parsed.reason === "too_large" ? 413 : 400, headers: { "Cache-Control": "private, no-store, max-age=0, must-revalidate" } }
    );
  }
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  const boundedRequest = new Request(request.url, {
    method: request.method,
    headers,
    body: JSON.stringify(parsed.value),
  });
  const response = clearLegacyAssessmentCookie(await handler(boundedRequest));
  if (deletingUserId && response.ok) {
    try { await getDb()?.delete(rateLimit).where(eq(rateLimit.key, `api:predict:${deletingUserId}`)); }
    catch { /* User deletion is complete; stale throttling metadata is harmless. */ }
  }
  return response;
}

export async function POST(request: Request) {
  return handleMutation(request, handlers.POST);
}

export async function PATCH(request: Request) {
  return handleMutation(request, handlers.PATCH);
}

export async function PUT(request: Request) {
  return handleMutation(request, handlers.PUT);
}

export async function DELETE(request: Request) {
  return handleMutation(request, handlers.DELETE);
}
