import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { processEnv } from "@next/env";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const enabled = process.env.RUN_LIVE_HISTORY === "1";
const BASE = process.env.LIVE_BASE_URL ?? "http://localhost:3000";
const DAY = 24 * 60 * 60 * 1000;

describe.skipIf(!enabled)("live history & dashboard (Neon + running servers)", () => {
  const marker = randomUUID();
  const emailA = `cardioai-hist-a-${marker}@example.test`;
  const emailB = `cardioai-hist-b-${marker}@example.test`;
  const password = "Synthetic-History!Password-2026";
  let sql: ReturnType<typeof import("@neondatabase/serverless").neon>;
  let userA = "";
  let userB = "";
  let cookieA = "";
  let cookieB = "";
  const syntheticIps: string[] = [];
  const fixtureIds: string[] = [];

  // 12 deterministic rows for user A at varied ages, risk categories,
  // probabilities and model versions.
  const offsetsDays = [1, 2, 3, 5, 8, 12, 20, 35, 60, 95, 120, 200];
  const fixtures = offsetsDays.map((daysAgo, i) => ({
    daysAgo,
    predictedClass: i % 3 === 0 ? 1 : 0,
    probability: [0.12, 0.31, 0.55, 0.68, 0.83, 0.21, 0.47, 0.74, 0.19, 0.62, 0.36, 0.9][i],
    riskCategory: i % 2 === 0 ? "low" : "high",
    modelVersion: i >= 10 ? "lr-1.1.0" : "lr-1.0.0",
  }));

  function nextIp() {
    const ip = `203.0.113.${syntheticIps.length + 10}`;
    syntheticIps.push(ip);
    return ip;
  }

  function sessionCookie(res: Response): string {
    const cookies =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [res.headers.get("set-cookie") ?? ""];
    return cookies.find((c) => /^(?:__Secure-)?better-auth\.session_token=/.test(c))?.split(";", 1)[0] ?? "";
  }

  async function api(path: string, cookie = cookieA, init: RequestInit = {}) {
    const headers = new Headers({
      Origin: BASE,
      "Sec-Fetch-Site": "same-origin",
      "Content-Type": "application/json",
      "X-Forwarded-For": nextIp(),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(init.headers as Record<string, string> | undefined),
    });
    return fetch(`${BASE}${path}`, { ...init, headers });
  }

  async function signup(email: string, name: string) {
    const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE,
        "Sec-Fetch-Site": "same-origin",
        "X-Forwarded-For": nextIp(),
      },
      body: JSON.stringify({ name, email, password, privacyPolicyAccepted: true }),
    });
    return res;
  }

  const validInput = {
    age: 63, sex: "male", cp: 1, trestbps: 145, chol: 233, fbs: true,
    restecg: 2, thalach: 150, exang: false, oldpeak: 2.3, slope: 3, ca: 0, thal: 6,
  };

  beforeAll(async () => {
    const envPath = resolve(process.cwd(), ".env.local");
    processEnv([{ path: envPath, contents: readFileSync(envPath, "utf8"), env: {} }], process.cwd(), console, true);
    if (!process.env.DATABASE_URL) throw new Error("Live history test requires DATABASE_URL in .env.local.");
    const { neon } = await import("@neondatabase/serverless");
    sql = neon(process.env.DATABASE_URL);

    const resA = await signup(emailA, "Synthetic History A");
    expect(resA.status).toBe(200);
    userA = (await resA.json()).user.id as string;
    cookieA = sessionCookie(resA);
    expect(cookieA).toBeTruthy();

    const resB = await signup(emailB, "Synthetic History B");
    expect(resB.status).toBe(200);
    userB = (await resB.json()).user.id as string;
    cookieB = sessionCookie(resB);
    expect(cookieB).toBeTruthy();
  }, 120_000);

  afterAll(async () => {
    if (userA) {
      await sql`DELETE FROM assessment_history WHERE user_id = ${userA}`;
      await sql`DELETE FROM auth_user WHERE id = ${userA} AND email = ${emailA}`;
      await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${userA}`}`;
    }
    if (userB) {
      await sql`DELETE FROM assessment_history WHERE user_id = ${userB}`;
      await sql`DELETE FROM auth_user WHERE id = ${userB} AND email = ${emailB}`;
      await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${userB}`}`;
    }
    for (const ip of syntheticIps) {
      await sql`DELETE FROM auth_rate_limit WHERE key LIKE ${`${ip}|%`}`;
    }
  }, 120_000);

  it("rejects unauthenticated access to history and analytics", { timeout: 90_000 }, async () => {
    for (const path of ["/api/history", "/api/history?analytics=1", "/api/history?page=1&risk=high"]) {
      const res = await api(path, "");
      expect(res.status).toBe(401);
      expect(res.headers.get("cache-control")).toContain("no-store");
    }
  });

  it("enforces the Neon-backed per-account prediction limit", { timeout: 90_000 }, async () => {
    const key = `api:predict:${userA}`;
    const now = Date.now();
    await sql`INSERT INTO auth_rate_limit (id, key, count, last_request) VALUES (${randomUUID()}, ${key}, 10, ${now}) ON CONFLICT (key) DO UPDATE SET count = 10, last_request = ${now}`;
    try {
      const response = await fetch(`${BASE}/api/predict`, {
        method: "POST",
        headers: { Cookie: cookieA, Origin: BASE, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" },
        body: JSON.stringify({ input: validInput }),
      });
      expect(response.status).toBe(429);
      expect(response.headers.get("cache-control")).toContain("no-store");
    } finally {
      await sql`DELETE FROM auth_rate_limit WHERE key = ${key}`;
    }
  });

  it("reports an empty dashboard for a fresh account", { timeout: 90_000 }, async () => {
    const res = await api("/api/history?analytics=1", cookieB);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      total: 0, latest: null, averageProbability: null,
      distribution: {}, trend: [], recent: [],
    });
    const list = await api("/api/history?page=1", cookieB);
    expect((await list.json()).total).toBe(0);
  });

  it("persists deterministic fixtures and returns accurate account-scoped analytics", { timeout: 120_000 }, async () => {
    for (const f of fixtures) {
      const created = new Date(Date.now() - f.daysAgo * DAY);
      const rows = await sql`INSERT INTO assessment_history (user_id, predicted_class, probability, risk_category, model_name, model_version, created_at)
        VALUES (${userA}, ${f.predictedClass}, ${f.probability}, ${f.riskCategory}, 'CardioAI', ${f.modelVersion}, ${created}) RETURNING id` as unknown as Array<{ id: string }>;
      fixtureIds.push(rows[0].id);
    }

    const res = await api("/api/history?analytics=1");
    expect(res.status).toBe(200);
    const analytics = await res.json();
    expect(analytics.total).toBe(12);
    const expectedMean = fixtures.reduce((s, f) => s + f.probability, 0) / 12;
    expect(analytics.averageProbability).toBeCloseTo(expectedMean, 10);
    const low = fixtures.filter((f) => f.riskCategory === "low").length;
    expect(analytics.distribution).toEqual({ low, high: 12 - low });
    // Latest = most recent fixture (1 day ago); trend chronological; recent newest-first.
    expect(analytics.latest.id).toBe(fixtureIds[0]);
    expect(analytics.trend.map((x: { id: string }) => x.id)).toEqual([...fixtureIds].reverse());
    expect(analytics.recent[0].id).toBe(fixtureIds[0]);
    expect(analytics.recent).toHaveLength(5);

    // Account isolation: user B sees none of A's records.
    const other = await api("/api/history?analytics=1", cookieB);
    expect((await other.json()).total).toBe(0);
    const otherList = await api("/api/history?page=1", cookieB);
    const otherBody = await otherList.json();
    expect(otherBody.items.every((x: { id: string }) => !fixtureIds.includes(x.id))).toBe(true);
  });

  it("filters by search, risk category, date range, sorting and paginates server-side", { timeout: 120_000 }, async () => {
    // Search matches model version metadata.
    const q = await api("/api/history?page=1&q=lr-1.1.0");
    const qBody = await q.json();
    expect(qBody.total).toBe(2);
    expect(qBody.items.every((x: { modelVersion: string }) => x.modelVersion === "lr-1.1.0")).toBe(true);

    // Risk filter.
    const high = await api("/api/history?page=1&risk=high");
    const highBody = await high.json();
    expect(highBody.total).toBe(fixtures.filter((f) => f.riskCategory === "high").length);
    expect(highBody.items.every((x: { riskCategory: string }) => x.riskCategory === "high")).toBe(true);

    // Date range: fixtures 1..20 days ago => from 25 days ago to today.
    const to = new Date().toISOString().slice(0, 10);
    const fromDate = new Date(Date.now() - 25 * DAY).toISOString().slice(0, 10);
    const ranged = await api(`/api/history?page=1&from=${fromDate}&to=${to}`);
    const rangedBody = await ranged.json();
    expect(rangedBody.total).toBe(7); // offsets 1,2,3,5,8,12,20

    // Boundary: from = today+1day => nothing.
    const future = new Date(Date.now() + DAY).toISOString().slice(0, 10);
    const none = await api(`/api/history?page=1&from=${future}&to=${future}`);
    expect((await none.json()).total).toBe(0);

    // Sorting.
    const highest = await api("/api/history?page=1&sort=highest");
    const highestBody = await highest.json();
    expect(Math.max(...highestBody.items.map((x: { probability: number }) => x.probability))).toBe(0.9);
    const lowest = await api("/api/history?page=1&sort=lowest");
    const lowestBody = await lowest.json();
    expect(lowestBody.items[0].probability).toBe(0.12);
    const oldest = await api("/api/history?page=1&sort=oldest");
    const oldestBody = await oldest.json();
    expect(oldestBody.items[0].id).toBe(fixtureIds[11]);

    // Pagination: 12 records, pageSize 10.
    const p1 = await api("/api/history?page=1");
    const p1Body = await p1.json();
    expect(p1Body.items).toHaveLength(10);
    expect(p1Body.total).toBe(12);
    const p2 = await api("/api/history?page=2");
    const p2Body = await p2.json();
    expect(p2Body.items).toHaveLength(2);
    expect(p2Body.page).toBe(2);

    // Invalid params rejected.
    for (const bad of ["risk=medium", "sort=xyz", "from=2026-02-30", "page=0", "page=10001"]) {
      const res = await api(`/api/history?${bad}`);
      expect(res.status, bad).toBe(400);
    }
  });

  it("serves assessment details with ownership enforcement", { timeout: 90_000 }, async () => {
    const id = fixtureIds[0];
    const own = await api(`/api/history/${id}`);
    expect(own.status).toBe(200);
    const body = await own.json();
    expect(body.item.id).toBe(id);
    expect(body.item.probability).toBe(fixtures[0].probability);
    expect(body.item.modelVersion).toBe("lr-1.0.0");
    // No raw measurements exposed.
    expect(JSON.stringify(body.item)).not.toMatch(/age|chol|trestbps|thalach/i);

    // Cross-account and anonymous access rejected.
    expect((await api(`/api/history/${id}`, cookieB)).status).toBe(404);
    expect((await api(`/api/history/${id}`, "")).status).toBe(401);
    expect((await api("/api/history/not-a-uuid")).status).toBe(400);
  });

  it("runs real predictions and only persists when save consent is given", { timeout: 120_000 }, async () => {
    const before = (await (await api("/api/history?analytics=1", cookieB)).json()).total as number;

    const unsaved = await api("/api/predict", cookieB, {
      method: "POST",
      body: JSON.stringify({ input: validInput, saveToHistory: false }),
    });
    expect(unsaved.status).toBe(200);
    const unsavedBody = await unsaved.json();
    expect(unsavedBody.persisted).toBe(false);
    expect(unsavedBody.probability).toBeGreaterThanOrEqual(0);
    expect(unsavedBody.probability).toBeLessThanOrEqual(1);
    expect(unsavedBody.riskLevel).toMatch(/^(low|high)$/);

    const afterUnsave = (await (await api("/api/history?analytics=1", cookieB)).json()).total as number;
    expect(afterUnsave).toBe(before);

    const saved = await api("/api/predict", cookieB, {
      method: "POST",
      body: JSON.stringify({ input: validInput, saveToHistory: true }),
    });
    expect(saved.status).toBe(200);
    const savedBody = await saved.json();
    expect(savedBody.persisted).toBe(true);
    expect(savedBody.recordId).toBeTruthy();

    const afterSave = (await (await api("/api/history?analytics=1", cookieB)).json()).total as number;
    expect(afterSave).toBe(before + 1);

    // The saved record is retrievable and owned by B only.
    const detail = await api(`/api/history/${savedBody.recordId}`, cookieB);
    expect(detail.status).toBe(200);
    expect((await api(`/api/history/${savedBody.recordId}`)).status).toBe(404);
  });

  it("deletes individual and complete history with statistics refresh", { timeout: 90_000 }, async () => {
    const id = fixtureIds[0];
    const del = await api(`/api/history/${id}`, cookieA, { method: "DELETE" });
    expect(del.status).toBe(200);
    expect((await api(`/api/history/${id}`)).status).toBe(404);
    expect((await del.json()).success).toBe(true);

    const analytics = await (await api("/api/history?analytics=1")).json();
    expect(analytics.total).toBe(11);

    // Cross-account delete cannot touch B's records.
    const foreign = await api(`/api/history/${fixtureIds[1]}`, cookieB, { method: "DELETE" });
    expect(foreign.status).toBe(404);

    const clear = await api("/api/history", cookieA, { method: "DELETE" });
    expect(clear.status).toBe(200);
    const cleared = await clear.json();
    expect(cleared.deleted).toBe(11);

    const empty = await (await api("/api/history?analytics=1")).json();
    expect(empty.total).toBe(0);
    expect(empty.latest).toBeNull();
    expect(empty.averageProbability).toBeNull();

    // User B's saved prediction survives A's purge.
    const bAnalytics = await (await api("/api/history?analytics=1", cookieB)).json();
    expect(bAnalytics.total).toBe(1);
  });
});
