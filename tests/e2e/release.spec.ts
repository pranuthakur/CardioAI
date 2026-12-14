import { expect, test, type Page } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";
const PASSWORD = "Synthetic-Release!Password-2026";
const INPUT = {
  age: 58,
  sex: "male",
  cp: 2,
  trestbps: 132,
  chol: 218,
  fbs: false,
  restecg: 0,
  thalach: 158,
  exang: false,
  oldpeak: 1.1,
  slope: 2,
  ca: 0,
  thal: 3,
};

async function signup(page: Page, name: string, email: string) {
  const base = new URL(BASE_URL);
  // Auth endpoints are rate limited per window; wait for the window to reset
  // instead of failing the whole spec when the suite runs back-to-back.
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await page.request.post("/api/auth/sign-up/email", {
      headers: { Origin: base.origin, "Sec-Fetch-Site": "same-origin" },
      data: { name, email, password: PASSWORD, privacyPolicyAccepted: true },
    });
    if (res.status() !== 429) return res;
    const retryAfter = Number(res.headers()["retry-after"]);
    await page.waitForTimeout(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 65_000);
  }
  return page.request.post("/api/auth/sign-up/email", {
    headers: { Origin: base.origin, "Sec-Fetch-Site": "same-origin" },
    data: { name, email, password: PASSWORD, privacyPolicyAccepted: true },
  });
}

async function cleanupAccount(email: string, name: string) {
  try {
    loadEnvConfig(process.cwd());
    if (!process.env.DATABASE_URL) throw new Error("Database configuration unavailable");
    const sql = neon(process.env.DATABASE_URL);
    const users = await sql`SELECT id FROM auth_user WHERE email = ${email} AND name = ${name}`;
    for (const user of users) {
      await sql`DELETE FROM assessment_history WHERE user_id = ${user.id}`;
      await sql`DELETE FROM auth_user WHERE id = ${user.id}`;
      await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${user.id}`}`;
    }
    if (users.length) console.log(`Cleaned ${users.length} synthetic release account(s).`);
  } catch {
    console.error("Synthetic release account cleanup failed; database details withheld.");
  }
}

async function fillAssessment(page: Page) {
  await page.goto("/assessment", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Age").fill(String(INPUT.age));
  await page.getByLabel("Sex").selectOption(INPUT.sex);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Resting blood pressure").fill(String(INPUT.trestbps));
  await page.getByLabel("Serum cholesterol").fill(String(INPUT.chol));
  await page.getByLabel("Maximum heart rate achieved").fill(String(INPUT.thalach));
  await page.getByLabel("ST depression").fill(String(INPUT.oldpeak));
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Chest pain type").selectOption(String(INPUT.cp));
  await page.getByLabel("Resting ECG").selectOption(String(INPUT.restecg));
  await page.getByLabel("ST segment slope").selectOption(String(INPUT.slope));
  await page.getByLabel("Major vessels").selectOption(String(INPUT.ca));
  await page.getByLabel("Thallium stress test").selectOption(String(INPUT.thal));
}

async function signOutViaUi(page: Page, name: string) {
  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await page.locator("summary").filter({ hasText: name }).first().click();
  await page.getByRole("button", { name: "Sign Out" }).click();
  await page.waitForURL(/\/login(?:\?.*)?$/, { timeout: 30_000 });
}

test("authentication lifecycle: register, invalid login, protected routes, logout, back button", async ({ page }) => {
  test.setTimeout(180_000);
  const email = `phase14-auth-${randomUUID()}@example.test`;
  let accountCreated = false;
  try {
    // Protected routes redirect anonymous visitors to sign-in.
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/, { timeout: 30_000 });
    await page.goto("/history", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/, { timeout: 30_000 });
    await page.goto("/account", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/, { timeout: 30_000 });
    const anonPredict = await page.request.post("/api/predict", {
      headers: { Origin: new URL(BASE_URL).origin, "Sec-Fetch-Site": "same-origin" },
      data: { input: INPUT },
    });
    expect(anonPredict.status()).toBe(401);
    const anonHistory = await page.request.get("/api/history");
    expect(anonHistory.status()).toBe(401);

    // Registration through the rendered form.
    await page.goto("/register", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await page.getByLabel("Full name").fill("Riley Chen");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Confirm password").fill(PASSWORD);
    await page.locator('input[name="privacyPolicyAccepted"]').check();
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.waitForURL(/\/(?:dashboard)?(?:\?.*)?$/, { waitUntil: "commit", timeout: 30_000 });
    accountCreated = true;
    const session = await page.request.get("/api/auth/get-session");
    expect((await session.json() as { user?: { email?: string } }).user?.email).toBe(email);

    // Duplicate registration is rejected without leaking which field failed.
    const duplicate = await signup(page, "Riley Chen", email);
    expect(duplicate.status()).not.toBe(200);

    // Sign out, then verify invalid credentials and the back button.
    await signOutViaUi(page, "Riley Chen");
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/, { timeout: 30_000 });
    await page.goBack();
    await page.waitForLoadState("domcontentloaded");
    await expect(page).not.toHaveURL(/\/dashboard/);

    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Wrong-Password-999!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Unable to sign in" })).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/(?:dashboard)?(?:\?.*)?$/, { waitUntil: "commit", timeout: 30_000 });
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
  } finally {
    if (accountCreated) await cleanupAccount(email, "Riley Chen");
  }
});

test("password recovery entry points show safe, generic responses", async ({ page }) => {
  test.setTimeout(120_000);
  const base = new URL(BASE_URL);
  await page.goto("/forgot-password", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await page.getByLabel("Email address").fill(`nobody-${randomUUID()}@example.test`);
  await page.getByRole("button", { name: "Send Reset Link" }).click();
  await expect(page.getByRole("status")).toContainText("If an account matches that address");

  await page.goto("/reset-password", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("This reset link is invalid or expired.", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Request New Link" })).toBeVisible();

  await page.goto("/reset-password?token=definitely-not-a-real-token", { waitUntil: "domcontentloaded" });
  await page.getByLabel("New password").fill("Another-Synthetic!Pass-2026");
  await page.getByLabel("Confirm password").fill("Another-Synthetic!Pass-2026");
  await page.getByRole("button", { name: "Reset Password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "invalid or expired" })).toBeVisible();
  expect(base.origin).toBeTruthy();
});

test("assessment workflow: validation, unsaved consent, PDF download, and ML failure state", async ({ page }) => {
  test.setTimeout(240_000);
  const email = `phase14-assess-${randomUUID()}@example.test`;
  let accountCreated = false;
  try {
    const res = await signup(page, "Casey Morgan", email);
    expect(res.status()).toBe(200);
    accountCreated = true;

    // ML service unavailable: inputs are retained and an understandable status is shown.
    await page.route("**/api/predict", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "unavailable" }) }));
    await fillAssessment(page);
    await page.getByRole("button", { name: "Run Assessment" }).click();
    await expect(page.getByText("The prediction service is temporarily unavailable.")).toBeVisible({ timeout: 30_000 });
    // Entries are retained: stepping back reveals the previously filled values.
    await page.getByRole("button", { name: "Previous step" }).click();
    await page.getByRole("button", { name: "Previous step" }).click();
    await expect(page.getByLabel("Age")).toHaveValue(String(INPUT.age));
    await page.unroute("**/api/predict");

    // Validation blocks incomplete submissions.
    await page.goto("/assessment", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "correct the highlighted fields" })).toBeVisible();

    // Complete assessment without saving consent.
    await fillAssessment(page);
    await expect(page.getByLabel("Save this prediction to my account history")).not.toBeChecked();
    const historyBefore = await page.request.get("/api/history?analytics=1");
    const countBefore = (await historyBefore.json() as { total: number }).total;
    await page.getByRole("button", { name: "Run Assessment" }).click();
    await page.waitForURL(/\/results(?:\?.*)?$/, { timeout: 60_000 });
    await expect(page.getByRole("heading", { name: "Prediction result", exact: true })).toBeVisible();
    await expect(page.getByText(/probability/).first()).toBeVisible();
    const historyAfter = await page.request.get("/api/history?analytics=1");
    expect((await historyAfter.json() as { total: number }).total).toBe(countBefore);
    const tempInput = await page.evaluate(() => sessionStorage.getItem("cardioai:last-assessment-input"));
    expect(tempInput).toContain(`"age":${INPUT.age}`);

    // Current-assessment PDF downloads client-side without persisting anything.
    const downloadPromise = page.waitForEvent("download", { timeout: 60_000 });
    await page.getByRole("button", { name: "Download PDF Report" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const fs = await import("node:fs/promises");
    const header = await fs.readFile(downloadPath!, { encoding: "latin1" });
    expect(header.startsWith("%PDF-")).toBe(true);
    const historyFinal = await page.request.get("/api/history?analytics=1");
    expect((await historyFinal.json() as { total: number }).total).toBe(countBefore);
  } finally {
    if (accountCreated) await cleanupAccount(email, "Casey Morgan");
  }
});

test("dashboard, history search/filter/sort, comparison, and deletion", async ({ page }) => {
  test.setTimeout(240_000);
  const email = `phase14-hist-${randomUUID()}@example.test`;
  let accountCreated = false;
  const savedIds: string[] = [];
  try {
    const res = await signup(page, "Jordan Blake", email);
    expect(res.status()).toBe(200);
    accountCreated = true;

    // Seed two saved predictions through the real model API.
    for (const input of [INPUT, { ...INPUT, age: 64, chol: 246, oldpeak: 2.1, cp: 3 }]) {
      const prediction = await page.request.post("/api/predict", {
        headers: { Origin: new URL(BASE_URL).origin, "Sec-Fetch-Site": "same-origin" },
        data: { input, saveToHistory: true },
      });
      expect(prediction.status()).toBe(200);
      const body = await prediction.json() as { recordId?: string; persisted?: boolean };
      expect(body.persisted).toBe(true);
      savedIds.push(body.recordId!);
    }

    // Dashboard shows greeting, summary stats, and charts.
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Welcome back, Jordan/ })).toBeVisible();
    await expect(page.getByRole("status", { name: "Loading dashboard statistics" })).toHaveCount(0);
    const summaryRegion = page.locator('section[aria-label="Saved assessment summary"]');
    await expect(summaryRegion.getByText("Saved assessments")).toBeVisible();
    await expect(summaryRegion.getByText("2", { exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: /Saved model estimated probabilities/ })).toBeVisible();
    await expect(page.getByRole("img", { name: "Saved assessment category distribution" })).toBeVisible();

    // History: count, search, sort, detail view.
    await page.goto("/history", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("2 matching records", { exact: true })).toBeVisible();
    await page.getByLabel("Search history").fill("cardioai");
    await expect(page.getByText("2 matching records", { exact: true })).toBeVisible();
    await page.getByLabel("Search history").fill("nomatch-version-xyz");
    await expect(page.getByText("No matching records")).toBeVisible();
    await page.getByRole("button", { name: "Reset filters" }).first().click();
    await expect(page.getByText("2 matching records", { exact: true })).toBeVisible();
    await page.getByLabel("Sort history").selectOption("oldest");
    await expect(page.getByText("2 matching records", { exact: true })).toBeVisible();
    await page.getByLabel("Sort history").selectOption("newest");

    // Detail view for an owned record.
    await page.goto(`/history?record=${savedIds[0]}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Assessment details" })).toBeVisible();
    await expect(page.getByText("What this means", { exact: true })).toBeVisible();

    // Authenticated cross-origin mutation is rejected by the CSRF guard.
    const foreignPredict = await page.request.post("/api/predict", {
      headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" },
      data: { input: INPUT },
    });
    expect(foreignPredict.status()).toBe(403);

    // Comparison of two saved records.
    await page.goto("/history", { waitUntil: "domcontentloaded" });
    const compareButtons = page.getByRole("button", { name: "Compare", exact: true });
    await compareButtons.first().click();
    await compareButtons.first().click();
    await expect(page.getByRole("heading", { name: "Compare assessments" })).toBeVisible();

    // Individual deletion updates the list and dashboard totals.
    await page.goto("/history", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("2 matching records", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Delete this assessment" }).first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("1 matching record", { exact: true })).toBeVisible();
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("status", { name: "Loading dashboard statistics" })).toHaveCount(0);
    await expect(summaryRegion.getByText("1", { exact: true })).toBeVisible();
  } finally {
    if (accountCreated) await cleanupAccount(email, "Jordan Blake");
  }
});

test("account settings: profile, password verification, theme, sessions, deletion", async ({ page }) => {
  test.setTimeout(240_000);
  const email = `phase14-acct-${randomUUID()}@example.test`;
  let accountCreated = false;
  try {
    const res = await signup(page, "Sam Rivera", email);
    expect(res.status()).toBe(200);
    accountCreated = true;

    await page.goto("/account", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
    await expect(page.getByText("Loading sessions…", { exact: true })).toHaveCount(0, { timeout: 30_000 });

    // Profile edit; email stays read-only.
    const emailField = page.getByLabel("Registered email address");
    await expect(emailField).toHaveAttribute("readonly", "");
    await page.getByLabel("Full name").fill("Sam R. Rivera");
    await page.getByRole("button", { name: "Save Changes" }).first().click();
    await expect(page.getByText("Profile updated")).toBeVisible({ timeout: 30_000 });

    // Wrong current password is rejected.
    const securityForm = page.locator("#security");
    await securityForm.getByLabel("Current password").fill("Not-The-Password-1!");
    await securityForm.getByLabel("New password", { exact: true }).fill("Replacement!Pass-2026");
    await securityForm.getByLabel("Confirm new password").fill("Replacement!Pass-2026");
    await securityForm.getByRole("button", { name: "Change Password" }).click();
    await expect(page.getByRole("status").filter({ hasText: /password|invalid|incorrect|could not/i }).first()).toBeVisible({ timeout: 30_000 });

    // Theme radios persist to the document class.
    await page.locator("#appearance").getByLabel("Dark", { exact: true }).check();
    await expect.poll(() => page.locator("html").evaluate((el) => el.classList.contains("dark"))).toBe(true);
    await page.locator("#appearance").getByLabel("Light", { exact: true }).check();
    await expect.poll(() => page.locator("html").evaluate((el) => el.classList.contains("dark"))).toBe(false);

    // Correct password change succeeds and revokes other sessions.
    await securityForm.getByLabel("Current password").fill(PASSWORD);
    await securityForm.getByLabel("New password", { exact: true }).fill("Replacement!Pass-2026");
    await securityForm.getByLabel("Confirm new password").fill("Replacement!Pass-2026");
    await securityForm.getByRole("button", { name: "Change Password" }).click();
    await expect(page.getByText("Password changed")).toBeVisible({ timeout: 30_000 });

    // Account deletion requires the DELETE confirmation and current password.
    const danger = page.locator("#danger-zone");
    await danger.getByLabel("Current password").fill("Replacement!Pass-2026");
    await danger.getByLabel("Type DELETE to confirm").fill("DELETE");
    await danger.getByRole("button", { name: "Delete Account" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Delete Account" }).click();
    await page.waitForURL(/\/login\?accountDeleted=1/, { timeout: 30_000 });
    accountCreated = false;

    // The deleted account can no longer authenticate.
    const relogin = await page.request.post("/api/auth/sign-in/email", {
      headers: { Origin: new URL(BASE_URL).origin, "Sec-Fetch-Site": "same-origin" },
      data: { email, password: "Replacement!Pass-2026" },
    });
    expect(relogin.status()).not.toBe(200);
    const session = await page.request.get("/api/auth/get-session");
    const sessionBody = await session.json() as { user?: unknown } | null;
    expect(sessionBody?.user ?? null).toBeNull();
  } finally {
    if (accountCreated) await cleanupAccount(email, "Sam Rivera");
  }
});

test("security posture: headers, CSRF origin checks, and invalid routes", async ({ page }) => {
  test.setTimeout(120_000);
  const base = new URL(BASE_URL);

  const headers = await page.request.get("/login");
  const h = headers.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["content-security-policy"]).toContain("default-src 'self'");
  expect(h["cache-control"] ?? "").toContain("no-store");

  // Mutations with a foreign Origin are rejected; unauthenticated predict fails auth first.
  const foreign = await page.request.post("/api/predict", {
    headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" },
    data: { input: INPUT },
  });
  expect(foreign.status()).toBe(401);
  const foreignAccount = await page.request.post("/api/account", {
    headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json", "X-Requested-With": "CardioAI" },
    data: { action: "revoke-all" },
  });
  expect(foreignAccount.status()).toBe(403);

  // Missing assessment records and unknown routes produce safe responses.
  await page.goto("/definitely-not-a-real-route", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/could not be found|404/i).first()).toBeVisible({ timeout: 30_000 });
  expect(base.origin).toBeTruthy();
});
