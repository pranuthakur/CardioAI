import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { processEnv } from "@next/env";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AssessmentInput } from "@/types";
import type { AssessmentReportData, ReportFonts } from "@/lib/pdf/report-data";
import { generateAssessmentReportPdf } from "@/lib/pdf/generate";

const enabled = process.env.RUN_LIVE_PDF === "1";
const BASE = process.env.LIVE_BASE_URL ?? "http://localhost:3000";
const ROOT = resolve(process.cwd());

describe.skipIf(!enabled)("live PDF reports (Neon + running servers)", () => {
  const marker = randomUUID();
  const emailA = `cardioai-pdf-a-${marker}@example.test`;
  const emailB = `cardioai-pdf-b-${marker}@example.test`;
  const password = "Synthetic-Pdf!Password-2026";
  let sql: ReturnType<typeof import("@neondatabase/serverless").neon>;
  let userA = "";
  let userB = "";
  let cookieA = "";
  let cookieB = "";
  const syntheticIps: string[] = [];
  let recordId = "";
  let savedItem: Record<string, unknown> | null = null;

  const fonts: ReportFonts = {
    regular: new Uint8Array(readFileSync(resolve(ROOT, "public/fonts/NotoSans-Regular.ttf"))),
    bold: new Uint8Array(readFileSync(resolve(ROOT, "public/fonts/NotoSans-Bold.ttf"))),
  };

  const validInput: AssessmentInput = {
    age: 63, sex: "male", cp: 1, trestbps: 145, chol: 233, fbs: true,
    restecg: 2, thalach: 150, exang: false, oldpeak: 2.3, slope: 3, ca: 0, thal: 6,
  };

  function nextIp() {
    const ip = `198.51.100.${100 + syntheticIps.length}`;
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
    return fetch(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: BASE,
        "Sec-Fetch-Site": "same-origin",
        "X-Forwarded-For": nextIp(),
      },
      body: JSON.stringify({ name, email, password, privacyPolicyAccepted: true }),
    });
  }

  function toReportData(item: Record<string, unknown>, kind: "current" | "saved"): AssessmentReportData {
    const [modelName, ...versionParts] = String(item.modelVersion ?? "").includes("@")
      ? String(item.modelVersion).split("@")
      : [String(item.modelName ?? "CardioAI"), String(item.modelVersion ?? "")];
    return {
      kind,
      userName: "Synthetic PDF User",
      assessmentDate: String(item.createdAt ?? item.predictedAt ?? new Date().toISOString()),
      modelName,
      modelVersion: versionParts.join("@") || String(item.modelVersion ?? ""),
      predictedClass: Number(item.predictedClass ?? (Number(item.probability) >= 0.5 ? 1 : 0)),
      probability: Number(item.probability),
      riskCategory: String(item.riskCategory ?? item.riskLevel ?? "low"),
    };
  }

  function pdfOk(doc: ReturnType<typeof generateAssessmentReportPdf>): boolean {
    const bytes = new Uint8Array(doc.output("arraybuffer"));
    return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-" && bytes.length > 10_000;
  }

  beforeAll(async () => {
    const envPath = resolve(process.cwd(), ".env.local");
    processEnv([{ path: envPath, contents: readFileSync(envPath, "utf8"), env: {} }], process.cwd(), console, true);
    if (!process.env.DATABASE_URL) throw new Error("Live PDF test requires DATABASE_URL in .env.local.");
    const { neon } = await import("@neondatabase/serverless");
    sql = neon(process.env.DATABASE_URL);

    const resA = await signup(emailA, "Synthetic PDF A");
    expect(resA.status).toBe(200);
    userA = (await resA.json()).user.id as string;
    cookieA = sessionCookie(resA);

    const resB = await signup(emailB, "Synthetic PDF B");
    expect(resB.status).toBe(200);
    userB = (await resB.json()).user.id as string;
    cookieB = sessionCookie(resB);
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

  it("generates a report from a real saved prediction and enforces ownership", { timeout: 120_000 }, async () => {
    // Unsaved prediction first: nothing may persist.
    const unsaved = await api("/api/predict", cookieA, {
      method: "POST",
      body: JSON.stringify({ input: validInput, saveToHistory: false }),
    });
    expect(unsaved.status).toBe(200);
    const unsavedBody = await unsaved.json();
    expect(unsavedBody.persisted).toBe(false);

    const countAfterUnsave = await sql`SELECT count(*)::int AS c FROM assessment_history WHERE user_id = ${userA}` as unknown as Array<{ c: number }>;
    expect(countAfterUnsave[0].c).toBe(0);

    // Unsaved current-assessment report still generates from live data.
    const unsavedDoc = generateAssessmentReportPdf(
      { ...toReportData(unsavedBody as Record<string, unknown>, "current"), input: validInput },
      fonts
    );
    expect(pdfOk(unsavedDoc)).toBe(true);
    // Generation must not persist anything.
    const countAfterPdf = await sql`SELECT count(*)::int AS c FROM assessment_history WHERE user_id = ${userA}` as unknown as Array<{ c: number }>;
    expect(countAfterPdf[0].c).toBe(0);

    // Saved prediction.
    const saved = await api("/api/predict", cookieA, {
      method: "POST",
      body: JSON.stringify({ input: validInput, saveToHistory: true }),
    });
    expect(saved.status).toBe(200);
    const savedBody = await saved.json();
    expect(savedBody.persisted).toBe(true);
    recordId = savedBody.recordId as string;
    expect(recordId).toBeTruthy();

    // Fetch the owned record exactly as the detail UI does.
    const detail = await api(`/api/history/${recordId}`);
    expect(detail.status).toBe(200);
    const detailBody = await detail.json();
    savedItem = detailBody.item as Record<string, unknown>;
    expect(savedItem.id).toBe(recordId);

    // Saved report from real stored metadata (no measurements reconstructed).
    const savedDoc = generateAssessmentReportPdf(toReportData(savedItem, "saved"), fonts);
    expect(pdfOk(savedDoc)).toBe(true);

    // Ownership enforcement: other account and anonymous get 404/401.
    expect((await api(`/api/history/${recordId}`, cookieB)).status).toBe(404);
    expect((await api(`/api/history/${recordId}`, "")).status).toBe(401);

    // The persisted row stores no raw measurement fields.
    const rows = await sql`SELECT * FROM assessment_history WHERE id = ${recordId}` as unknown as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    const keys = Object.keys(rows[0]);
    for (const forbidden of ["age", "sex", "cp", "trestbps", "chol", "fbs", "restecg", "thalach", "exang", "oldpeak", "slope", "thal"]) {
      expect(keys).not.toContain(forbidden);
    }
  });
});
