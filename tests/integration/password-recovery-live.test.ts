import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { processEnv } from "@next/env";
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const enabled = process.env.RUN_LIVE_PASSWORD_RECOVERY === "1";
const BASE = process.env.LIVE_BASE_URL ?? "http://localhost:3000";
describe.skipIf(!enabled)("live Better Auth password recovery (Neon + controlled email)", () => {
  const email = `cardioai-recovery-${randomUUID()}@example.test`;
  const secondEmail = `cardioai-recovery-other-${randomUUID()}@example.test`;
  const oldPassword = "Old-Synthetic!Password-2026";
  const newPassword = "New-Synthetic!Password-2026";
  const captured: { email: string; name: string; url: string }[] = [];
  let auth: typeof import("@/lib/auth/auth").auth;
  let userId = "";
  let secondUserId = "";
  let sessionCookie = "";
  let secondSessionCookie = "";
  let historyId = "";
  let secondHistoryId = "";
  let sql: ReturnType<typeof import("@neondatabase/serverless").neon>;
  let syntheticIp = "";
  let rateIp = "";

  async function call(path: string, init: RequestInit = {}) {
    const headers = new Headers({ Origin: BASE, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json", ...(sessionCookie ? { Cookie: sessionCookie } : {}), ...(init.headers as Record<string, string> | undefined) });
    return auth.handler(new Request(`${BASE}/api/auth${path}`, { ...init, headers }));
  }

  async function requestReset(target: string, ip = syntheticIp) {
    return call("/request-password-reset", { method: "POST", headers: { "X-Forwarded-For": ip }, body: JSON.stringify({ email: target, redirectTo: `${BASE}/reset-password` }) });
  }

  function cookieForApp(cookie: string) {
    const pair = cookie.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator < 0) return cookie;
    const name = pair.slice(0, separator);
    const alias = name.startsWith("__Secure-") ? name.slice("__Secure-".length) : `__Secure-${name}`;
    return `${pair}; ${alias}${pair.slice(separator)}`;
  }

  beforeAll(async () => {
    // Next intentionally excludes .env.local when NODE_ENV=test. Load this
    // project-local ignored file explicitly for the opt-in live integration.
    const envPath = resolve(process.cwd(), ".env.local");
    processEnv([{ path: envPath, contents: readFileSync(envPath, "utf8"), env: {} }], process.cwd(), console, true);
    if (!process.env.DATABASE_URL) throw new Error("Live password recovery test requires DATABASE_URL in .env.local.");
    process.env.BETTER_AUTH_URL = BASE;
    const mail = await import("@/lib/email/password-reset");
    mail.setPasswordResetTestTransport(async (message) => { captured.push(message); });
    ({ auth } = await import("@/lib/auth/auth"));
    const { neon } = await import("@neondatabase/serverless");
    sql = neon(process.env.DATABASE_URL);
    syntheticIp = `198.51.100.${randomInt(1, 255)}`;
  }, 120_000);

  afterAll(async () => {
    if (userId && sql) {
      if (historyId) await sql`DELETE FROM assessment_history WHERE id = ${historyId} AND user_id = ${userId}`;
      await sql`DELETE FROM auth_user WHERE id = ${userId} AND email = ${email}`;
      await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${userId}`}`;
    }
    if (secondUserId && sql) {
      if (secondHistoryId) await sql`DELETE FROM assessment_history WHERE id = ${secondHistoryId} AND user_id = ${secondUserId}`;
      await sql`DELETE FROM auth_user WHERE id = ${secondUserId} AND email = ${secondEmail}`;
      await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${secondUserId}`}`;
    }
    if (syntheticIp && sql) await sql`DELETE FROM auth_rate_limit WHERE key LIKE ${`${syntheticIp}|%`}`;
    if (rateIp && sql) await sql`DELETE FROM auth_rate_limit WHERE key LIKE ${`${rateIp}|%`}`;
    const mail = await import("@/lib/email/password-reset");
    mail.setPasswordResetTestTransport(undefined);
  });

  it("issues, expires, consumes, changes credentials, revokes sessions, limits requests, and preserves records", async () => {
    const before = await sql`SELECT count(*) FILTER (WHERE user_id IS NULL)::int AS unlinked FROM assessment_history` as unknown as Array<{ unlinked: number }>;
    const signup = await call("/sign-up/email", { method: "POST", body: JSON.stringify({ name: "Synthetic Recovery", email, password: oldPassword, privacyPolicyAccepted: true }) });
    expect(signup.status).toBe(200);
    const created = await signup.json(); userId = created.user.id;
    sessionCookie = signup.headers.getSetCookie().find((item) => /^(?:__Secure-)?better-auth\.session_token=/.test(item))?.split(";", 1)[0] ?? "";
    expect(sessionCookie).toBeTruthy();
    const secondSession = await call("/sign-in/email", { method: "POST", body: JSON.stringify({ email, password: oldPassword }) });
    expect(secondSession.status).toBe(200);
    secondSessionCookie = secondSession.headers.getSetCookie().find((item) => item.startsWith("better-auth.session_token="))?.split(";", 1)[0] ?? "";
    expect(secondSessionCookie).toBeTruthy();
    const accountHistory = await sql`INSERT INTO assessment_history (user_id, predicted_class, probability, risk_category, model_name, model_version) VALUES (${userId}, 0, 0.12, 'low', 'test-model', 'synthetic') RETURNING id` as unknown as Array<{ id: string }>;
    historyId = accountHistory[0].id;

    const unknown = await requestReset(`unknown-${randomUUID()}@example.test`);
    const accepted = await requestReset(email);
    expect(unknown.status).toBe(200); expect(accepted.status).toBe(200);
    expect(await unknown.json()).toEqual(await accepted.json());
    const link = captured.at(-1)!.url;
    const token = new URL(link).pathname.split("/").at(-1)!;
    expect(token).toBeTruthy();

    const invalid = await call("/reset-password", { method: "POST", body: JSON.stringify({ token: randomUUID(), newPassword }) });
    expect(invalid.status).not.toBe(200);
    const weak = await call("/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: "weak-password" }) });
    expect(weak.status).not.toBe(200);

    const historyBefore = await sql`SELECT id FROM assessment_history WHERE id = ${historyId} AND user_id = ${userId}`;
    expect(historyBefore).toHaveLength(1);
    const reset = await call("/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword }) });
    expect(reset.status).toBe(200);
    const replay = await call("/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: oldPassword }) });
    expect(replay.status).not.toBe(200);
    const expiredResponse = await requestReset(email);
    expect(expiredResponse.status).toBe(200);
    const expiredToken = new URL(captured.at(-1)!.url).pathname.split("/").at(-1)!;
    await sql`UPDATE auth_verification SET expires_at = now() - interval '1 minute' WHERE identifier = ${`reset-password:${expiredToken}`}`;
    const expired = await call("/reset-password", { method: "POST", body: JSON.stringify({ token: expiredToken, newPassword }) });
    expect(expired.status).not.toBe(200);

    const oldLogin = await call("/sign-in/email", { method: "POST", body: JSON.stringify({ email, password: oldPassword }) });
    expect(oldLogin.status).not.toBe(200);
    const newLogin = await call("/sign-in/email", { method: "POST", body: JSON.stringify({ email, password: newPassword }) });
    expect(newLogin.status).toBe(200);
    const newSessionCookie = newLogin.headers.getSetCookie().find((item) => item.startsWith("better-auth.session_token="))?.split(";", 1)[0] ?? "";
    expect(newSessionCookie).toBeTruthy();
    const oldSession = await auth.api.getSession({ headers: new Headers({ Cookie: sessionCookie }) });
    expect(oldSession).toBeNull();
    const oldSecondSession = await auth.api.getSession({ headers: new Headers({ Cookie: secondSessionCookie }) });
    expect(oldSecondSession).toBeNull();
    const historyAfter = await sql`SELECT id FROM assessment_history WHERE id = ${historyId} AND user_id = ${userId}`;
    expect(historyAfter).toHaveLength(1);

    sessionCookie = newSessionCookie;
    const previousCookie = sessionCookie;
    sessionCookie = "";
    const secondSignup = await call("/sign-up/email", { method: "POST", body: JSON.stringify({ name: "Synthetic Recovery Other", email: secondEmail, password: oldPassword, privacyPolicyAccepted: true }) });
    expect(secondSignup.status).toBe(200);
    const secondUser = await secondSignup.json(); secondUserId = secondUser.user.id;
    secondSessionCookie = secondSignup.headers.getSetCookie().find((item) => item.startsWith("better-auth.session_token="))?.split(";", 1)[0] ?? "";
    sessionCookie = previousCookie;
    const secondRows = await sql`INSERT INTO assessment_history (user_id, predicted_class, probability, risk_category, model_name, model_version) VALUES (${secondUserId}, 1, 0.82, 'high', 'test-model', 'synthetic') RETURNING id` as unknown as Array<{ id: string }>;
    secondHistoryId = secondRows[0].id;

    const assessmentInput = { age: 63, sex: "male", cp: 1, trestbps: 145, chol: 233, fbs: true, restecg: 2, thalach: 150, exang: false, oldpeak: 2.3, slope: 3, ca: 0, thal: 6 };
    const predictionResponse = await fetch(`${BASE}/api/predict`, { method: "POST", headers: { Cookie: cookieForApp(newSessionCookie), Origin: BASE, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" }, body: JSON.stringify({ input: assessmentInput, saveToHistory: false }) });
    expect(predictionResponse.status).toBe(200);
    expect(typeof (await predictionResponse.json()).probability).toBe("number");
    const firstHistoryResponse = await fetch(`${BASE}/api/history`, { headers: { Cookie: cookieForApp(newSessionCookie) } });
    const secondHistoryResponse = await fetch(`${BASE}/api/history`, { headers: { Cookie: cookieForApp(secondSessionCookie) } });
    const firstHistoryJson = await firstHistoryResponse.json(); const secondHistoryJson = await secondHistoryResponse.json();
    expect(firstHistoryJson.items.map((row: { id: string }) => row.id)).toContain(historyId);
    expect(firstHistoryJson.items.map((row: { id: string }) => row.id)).not.toContain(secondHistoryId);
    expect(secondHistoryJson.items.map((row: { id: string }) => row.id)).toContain(secondHistoryId);
    expect(secondHistoryJson.items.map((row: { id: string }) => row.id)).not.toContain(historyId);
    const anonymousPrediction = await fetch(`${BASE}/api/predict`, { method: "POST", headers: { Origin: BASE, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" }, body: JSON.stringify({ input: assessmentInput }) });
    expect(anonymousPrediction.status).toBe(401);
    const anonymousDashboard = await fetch(`${BASE}/dashboard`, { redirect: "manual" });
    if (anonymousDashboard.status === 307) {
      expect(anonymousDashboard.headers.get("location")).toBe("/login");
    } else {
      // Next may stream a Server Component redirect as a 200 response with a
      // client-side redirect marker instead of a 307 status.
      expect(anonymousDashboard.status).toBe(200);
      const streamedRedirect = await anonymousDashboard.text();
      expect(streamedRedirect).toContain("NEXT_REDIRECT");
      expect(streamedRedirect).toContain("/login");
      expect(streamedRedirect).not.toContain("Synthetic Recovery");
    }

    rateIp = `198.51.100.${randomInt(1, 255)}`;
    const statuses = [];
    for (let i = 0; i < 4; i++) statuses.push((await requestReset(email, rateIp)).status);
    expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
    expect(statuses[3]).toBe(429);
    await sql`DELETE FROM auth_rate_limit WHERE key LIKE ${`${rateIp}|%`}`;
    const after = await sql`SELECT count(*) FILTER (WHERE user_id IS NULL)::int AS unlinked FROM assessment_history` as unknown as Array<{ unlinked: number }>;
    const owned = await sql`SELECT count(*)::int AS count FROM assessment_history WHERE user_id IN (${userId}, ${secondUserId})` as unknown as Array<{ count: number }>;
    expect(owned[0].count).toBe(2);
    expect(after[0].unlinked).toBe(before[0].unlinked);
  }, 120_000);
});
