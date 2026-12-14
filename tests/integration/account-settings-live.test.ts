import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { processEnv } from "@next/env";
import { randomInt, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const enabled = process.env.RUN_LIVE_ACCOUNT_SETTINGS === "1";
const BASE = process.env.LIVE_BASE_URL ?? "http://localhost:3000";
describe.skipIf(!enabled)("live account settings (Neon + Better Auth)", () => {
  const marker = randomUUID();
  const email = `cardioai-account-${marker}@example.test`;
  const otherEmail = `cardioai-account-other-${marker}@example.test`;
  const password = "Synthetic-Account!Password-2026";
  const changedPassword = "Synthetic-Changed!Password-2026";
  let auth: typeof import("@/lib/auth/auth").auth;
  let sql: ReturnType<typeof import("@neondatabase/serverless").neon>;
  let userId = "";
  let otherUserId = "";
  let historyId = "";
  let otherHistoryId = "";
  let cookies: string[] = [];
  let otherCookie = "";
  const syntheticLoginIps: string[] = [];

  async function call(path: string, init: RequestInit = {}, cookie = cookies[0] ?? "") {
    const headers = new Headers({ Origin: BASE, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(init.headers as Record<string, string> | undefined) });
    return auth.handler(new Request(`${BASE}/api/auth${path}`, { ...init, headers }));
  }
  function cookieForApp(cookie: string) {
    const pair = cookie.split(";", 1)[0];
    const separator = pair.indexOf("=");
    if (separator < 0) return cookie;
    const name = pair.slice(0, separator);
    const alias = name.startsWith("__Secure-") ? name.slice("__Secure-".length) : `__Secure-${name}`;
    return `${pair}; ${alias}${pair.slice(separator)}`;
  }
  async function accountMutation(cookie: string, body: Record<string, unknown>) {
    return fetch(`${BASE}/api/account`, { method: "POST", headers: { Cookie: cookieForApp(cookie), Origin: BASE, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }
  async function signIn(targetEmail: string, targetPassword: string) {
    const ip = `198.51.100.${syntheticLoginIps.length + 1}`;
    syntheticLoginIps.push(ip);
    return call("/sign-in/email", { method: "POST", headers: { "X-Forwarded-For": ip }, body: JSON.stringify({ email: targetEmail, password: targetPassword }) }, "");
  }
  const cookieFrom = (response: Response) => response.headers.getSetCookie().find((value) => /^(?:__Secure-)?better-auth\.session_token=/.test(value))?.split(";", 1)[0] ?? "";
  const signup = (targetEmail: string, name: string) => call("/sign-up/email", { method: "POST", body: JSON.stringify({ name, email: targetEmail, password, privacyPolicyAccepted: true }) }, "");
  const addHistory = async (owner: string, category: string) => {
    const rows = await sql`INSERT INTO assessment_history (user_id, predicted_class, probability, risk_category, model_name, model_version) VALUES (${owner}, 0, 0.12, ${category}, 'account-settings-test', 'synthetic') RETURNING id` as unknown as Array<{ id: string }>;
    return rows[0].id;
  };

  beforeAll(async () => {
    const envPath = resolve(process.cwd(), ".env.local");
    processEnv([{ path: envPath, contents: readFileSync(envPath, "utf8"), env: {} }], process.cwd(), console, true);
    if (!process.env.DATABASE_URL) throw new Error("Live account settings test requires DATABASE_URL in .env.local.");
    process.env.BETTER_AUTH_URL = BASE;
    const { neon } = await import("@neondatabase/serverless");
    sql = neon(process.env.DATABASE_URL);
    ({ auth } = await import("@/lib/auth/auth"));
  }, 120_000);

  afterAll(async () => {
    if (userId && sql) {
      if (historyId) await sql`DELETE FROM assessment_history WHERE id = ${historyId} AND user_id = ${userId}`;
      await sql`DELETE FROM auth_user WHERE id = ${userId} AND email = ${email}`;
      await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${userId}`}`;
    }
    if (otherUserId && sql) {
      if (otherHistoryId) await sql`DELETE FROM assessment_history WHERE id = ${otherHistoryId} AND user_id = ${otherUserId}`;
      await sql`DELETE FROM auth_user WHERE id = ${otherUserId} AND email = ${otherEmail}`;
      await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${otherUserId}`}`;
    }
    if (sql) for (const ip of syntheticLoginIps) await sql`DELETE FROM auth_rate_limit WHERE key LIKE ${`${ip}|%`}`;
  });

  it("updates names, verifies passwords, rotates sessions, isolates data, deletes account-owned history, and preserves legacy rows", async () => {
    const legacyBefore = await sql`SELECT count(*)::int AS count FROM assessment_history WHERE user_id IS NULL` as unknown as Array<{ count: number }>;
    const first = await signup(email, "Synthetic Account");
    expect(first.status).toBe(200);
    userId = (await first.json()).user.id as string;
    const firstCookie = cookieFrom(first);
    expect(firstCookie).toBeTruthy();
    const accountPage = await fetch(`${BASE}/account`, { headers: { Cookie: cookieForApp(firstCookie) } });
    expect(accountPage.status).toBe(200);
    const accountHtml = await accountPage.text();
    expect(accountHtml).toContain("Synthetic Account");
    expect(accountHtml).toContain("Personal Information");
    const secondLogin = await signIn(email, password);
    expect(secondLogin.status).toBe(200);
    let secondCookie = cookieFrom(secondLogin);
    expect(secondCookie).toBeTruthy();
    cookies = [firstCookie, secondCookie];

    const secondSession = await auth.api.getSession({ headers: new Headers({ Cookie: secondCookie }) });
    expect(secondSession).not.toBeNull();
    const revokeOne = await accountMutation(firstCookie, { action: "revoke-session", sessionId: secondSession!.session.id });
    expect(revokeOne.status).toBe(200);
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: secondCookie }) })).toBeNull();
    const replacementSecond = await signIn(email, password);
    expect(replacementSecond.status).toBe(200);
    secondCookie = cookieFrom(replacementSecond);

    const revokeOtherDevices = await accountMutation(firstCookie, { action: "revoke-others" });
    expect(revokeOtherDevices.status).toBe(200);
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: secondCookie }) })).toBeNull();
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: firstCookie }) })).not.toBeNull();
    const thirdLogin = await signIn(email, password);
    expect(thirdLogin.status).toBe(200);
    secondCookie = cookieFrom(thirdLogin);

    const nameUpdate = await call("/update-user", { method: "POST", body: JSON.stringify({ name: "Synthetic Account Renamed" }) });
    expect(nameUpdate.status).toBe(200);
    expect((await auth.api.getSession({ headers: new Headers({ Cookie: firstCookie }) }))?.user.name).toBe("Synthetic Account Renamed");
    const malformedName = await call("/update-user", { method: "POST", body: JSON.stringify({ name: "x" }) });
    expect(malformedName.status).not.toBe(200);

    historyId = await addHistory(userId, "low");
    const wrongCurrent = await call("/change-password", { method: "POST", body: JSON.stringify({ currentPassword: "Wrong-Synthetic!Password-2026", newPassword: changedPassword, revokeOtherSessions: true }) });
    expect(wrongCurrent.status).not.toBe(200);
    const passwordChange = await call("/change-password", { method: "POST", body: JSON.stringify({ currentPassword: password, newPassword: changedPassword, revokeOtherSessions: true }) });
    expect(passwordChange.status).toBe(200);
    const replacementCookie = cookieFrom(passwordChange);
    expect(replacementCookie).toBeTruthy();
    cookies = [replacementCookie];
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: firstCookie }) })).toBeNull();
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: secondCookie }) })).toBeNull();
    expect((await signIn(email, password)).status).toBe(401);
    const newLogin = await signIn(email, changedPassword);
    expect(newLogin.status).toBe(200);
    let newCookie = cookieFrom(newLogin);
    expect(newCookie).toBeTruthy();
    expect((await auth.api.getSession({ headers: new Headers({ Cookie: newCookie }) }))?.user.id).toBe(userId);
    cookies = [newCookie];

    const otherSignup = await signup(otherEmail, "Other Synthetic Account");
    expect(otherSignup.status).toBe(200);
    otherUserId = (await otherSignup.json()).user.id as string;
    otherCookie = cookieFrom(otherSignup);
    otherHistoryId = await addHistory(otherUserId, "high");
    const userRows = await sql`SELECT id FROM assessment_history WHERE user_id = ${userId}` as unknown as Array<{ id: string }>;
    const otherRows = await sql`SELECT id FROM assessment_history WHERE user_id = ${otherUserId}` as unknown as Array<{ id: string }>;
    expect(userRows.map((row) => row.id)).toContain(historyId);
    expect(userRows.map((row) => row.id)).not.toContain(otherHistoryId);
    expect(otherRows.map((row) => row.id)).toContain(otherHistoryId);
    expect(otherRows.map((row) => row.id)).not.toContain(historyId);
    const foreignSession = (await auth.api.listSessions({ headers: new Headers({ Cookie: otherCookie }) }))[0];
    let ownerSessions = await auth.api.listSessions({ headers: new Headers({ Cookie: newCookie }) });
    expect(ownerSessions.some((item) => item.id === foreignSession.id)).toBe(false);

    const extraLogin = await signIn(email, changedPassword);
    expect(extraLogin.status).toBe(200);
    const extraCookie = cookieFrom(extraLogin);
    const revokeEverything = await accountMutation(newCookie, { action: "revoke-all" });
    expect(revokeEverything.status).toBe(200);
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: newCookie }) })).toBeNull();
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: extraCookie }) })).toBeNull();
    const finalLogin = await signIn(email, changedPassword);
    expect(finalLogin.status).toBe(200);
    newCookie = cookieFrom(finalLogin);
    ownerSessions = await auth.api.listSessions({ headers: new Headers({ Cookie: newCookie }) });
    expect(ownerSessions.length).toBeGreaterThan(0);

    const deletionIp = `198.51.100.${randomInt(1, 255)}`;
    syntheticLoginIps.push(deletionIp);
    const deleted = await auth.handler(new Request(`${BASE}/api/auth/delete-user`, { method: "POST", headers: new Headers({ Origin: BASE, "Content-Type": "application/json", Cookie: newCookie, "X-Forwarded-For": deletionIp }), body: JSON.stringify({ password: changedPassword }) }));
    expect(deleted.status).toBe(200);
    const deletedUserId = userId;
    userId = "";
    expect(await auth.api.getSession({ headers: new Headers({ Cookie: newCookie }) })).toBeNull();
    const userAfterDelete = await sql`SELECT id FROM auth_user WHERE id = ${deletedUserId} AND email = ${email}`;
    expect(userAfterDelete).toHaveLength(0);
    const ownedHistoryAfterDelete = await sql`SELECT id FROM assessment_history WHERE id = ${historyId}`;
    expect(ownedHistoryAfterDelete).toHaveLength(0);
    const otherAccountRemains = await sql`SELECT id FROM auth_user WHERE id = ${otherUserId} AND email = ${otherEmail}`;
    expect(otherAccountRemains).toHaveLength(1);
    const legacyAfter = await sql`SELECT count(*)::int AS count FROM assessment_history WHERE user_id IS NULL` as unknown as Array<{ count: number }>;
    expect(legacyAfter[0].count).toBe(legacyBefore[0].count);
  }, 120_000);
});
