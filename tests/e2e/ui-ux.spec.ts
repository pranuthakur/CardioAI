import { expect, test, type Page } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import { neon } from "@neondatabase/serverless";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";
const AXE_SCRIPT = path.resolve("node_modules/axe-core/axe.min.js");
const SCREENSHOT_ROOT = path.resolve("documentation/ui-ux/screenshots/final");
const PASSWORD = "Synthetic-Phase13!Password-2026";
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

type AxeViolation = {
  id: string;
  impact: string | null;
  help: string;
  nodes: Array<{ target: string[]; failureSummary?: string }>;
};
type AxeGlobal = {
  run: (document: Document, options: { runOnly: string[] }) => Promise<{ violations: AxeViolation[] }>;
};

async function applyTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((value) => window.localStorage.setItem("cardioai-theme", value), theme);
}

async function capture(page: Page, area: string, mode: string, filename: string) {
  const directory = path.join(SCREENSHOT_ROOT, mode);
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: path.join(directory, `${filename}.png`), fullPage: !mode.startsWith("mobile-"), animations: "disabled" });
}

async function prepareComparison(page: Page) {
  await page.goto("/history", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("2 matching records", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Compare", exact: true }).first().click();
  await page.getByRole("button", { name: "Compare", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Compare assessments" })).toBeVisible();
}

async function checkA11y(page: Page, routeLabel: string) {
  await page.addScriptTag({ path: AXE_SCRIPT });
  const violations = await page.evaluate(async () => {
    const axe = (window as Window & { axe?: AxeGlobal }).axe;
    if (!axe) throw new Error("axe-core did not load in the browser.");
    const result = await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] });
    return result.violations;
  });
  const serious = violations.filter((issue) => issue.impact === "serious" || issue.impact === "critical");
  if (violations.length) {
    console.log(`A11Y ${routeLabel}: ${JSON.stringify(violations.map(({ id, impact, help, nodes }) => ({ id, impact, help, nodes: nodes.map((node) => node.target) })))}`);
  }
  expect(serious, `Serious/critical WCAG violations on ${routeLabel}`).toEqual([]);
  return violations;
}

test("responsive UI, themes, keyboard interactions, assessment, privacy, and accessibility", async ({ page }) => {
  test.setTimeout(300_000);
  const base = new URL(BASE_URL);
  const email = `phase13-ui-${randomUUID()}@example.test`;
  let accountCreated = false;
  const savedIds: string[] = [];
  const navigationLoads: Array<{ route: string; dclMs: number; loadMs: number }> = [];
  const serverErrors: string[] = [];
  const pageErrors: string[] = [];
  let capturedResultState: { lastPrediction: string; lastAssessmentInput: string } | null = null;

  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    page.on("response", (response) => {
      if (response.status() >= 500) {
        const issue = `${response.status()}: ${new URL(response.url()).pathname}`;
        serverErrors.push(issue);
        console.error(`Browser route returned ${issue}`);
      }
    });
    page.on("pageerror", (error) => {
      const safeMessage = error.message
        .replace(/[\w.+-]+@[\w.-]+/g, "<email>")
        .replace(/(token|secret|password|authorization|cookie)\s*[:=]\s*\S+/gi, "$1=<redacted>")
        .slice(0, 240);
      pageErrors.push(`${error.name}: ${safeMessage}`);
      console.error(`Browser page error ${error.name}: ${safeMessage}`);
    });
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    for (const [theme, mode] of [["light", "desktop-light"], ["dark", "desktop-dark"]] as const) {
      await page.getByRole("button", { name: `${theme === "dark" ? "Dark" : "Light"} theme` }).click();
      await expect.poll(() => page.locator("html").evaluate((html) => html.classList.contains("dark"))).toBe(theme === "dark");
      await capture(page, "login", mode, "login");
      if (theme === "light") {
        const violations = await checkA11y(page, "login");
        console.log(`A11Y summary login: ${violations.length} WCAG 2.1 A/AA findings`);
      }
    }
    for (const [theme, mode] of [["light", "mobile-light"], ["dark", "mobile-dark"]] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("button", { name: `${theme === "dark" ? "Dark" : "Light"} theme` }).click();
      await expect.poll(() => page.locator("html").evaluate((html) => html.classList.contains("dark"))).toBe(theme === "dark");
      await capture(page, "login", mode, "login");
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    const systemTheme = page.getByRole("button", { name: "System theme" });
    await systemTheme.click();
    await expect(systemTheme).toHaveAttribute("aria-pressed", "true");
    const systemPrefersDark = await page.evaluate(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
    await expect.poll(() => page.locator("html").evaluate((html) => html.classList.contains("dark"))).toBe(systemPrefersDark);

    // Create one isolated synthetic account, then use the rendered sign-in flow.
    const signup = await page.request.post("/api/auth/sign-up/email", {
      headers: { Origin: base.origin, "Sec-Fetch-Site": "same-origin" },
      data: { name: "Taylor Morgan", email, password: PASSWORD, privacyPolicyAccepted: true },
    });
    expect(signup.status()).toBe(200);
    accountCreated = true;
    const signupBody = await signup.json() as { user?: { id?: string } };
    expect(signupBody.user?.id).toBeTruthy();

    // Sign out the initial Better Auth session and verify the interactive login.
    const signedOut = await page.request.post("/api/auth/sign-out", {
      headers: { Origin: base.origin, "Sec-Fetch-Site": "same-origin" },
      data: {},
    });
    expect(signedOut.ok()).toBeTruthy();
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/(?:dashboard)?(?:\?.*)?$/, { waitUntil: "commit", timeout: 30_000 });
    const signedInSession = await page.request.get("/api/auth/get-session");
    expect(signedInSession.ok()).toBeTruthy();
    expect((await signedInSession.json() as { user?: { email?: string } }).user?.email).toBe(email);
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();

    // Seed two account-owned rows through the real model API for history/detail/compare views.
    for (const input of [INPUT, { ...INPUT, age: 64, chol: 246, oldpeak: 2.1, cp: 3 }]) {
      const prediction = await page.request.post("/api/predict", {
        headers: { Origin: base.origin, "Sec-Fetch-Site": "same-origin" },
        data: { input, saveToHistory: true },
      });
      expect(prediction.status()).toBe(200);
      const body = await prediction.json() as { recordId?: string; persisted?: boolean };
      expect(body.persisted).toBe(true);
      expect(body.recordId).toBeTruthy();
      savedIds.push(body.recordId!);
    }

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole("button", { name: "Light theme" }).click();
    const screenshotRoutes = [
      { name: "dashboard", path: "/dashboard" },
      { name: "assessment", path: "/assessment" },
      { name: "history", path: "/history" },
      { name: "details", path: `/history?record=${savedIds[0]}` },
      { name: "account", path: "/account" },
      { name: "privacy", path: "/privacy" },
    ] as const;

    // Complete the current assessment in the UI. Saving remains unchecked.
    await page.goto("/assessment", { waitUntil: "domcontentloaded" });
    const historyBefore = await page.request.get("/api/history?analytics=1");
    const countBefore = (await historyBefore.json() as { total: number }).total;
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "correct the highlighted fields" })).toBeVisible();
    await page.getByLabel("Age").fill("56");
    await page.getByLabel("Sex").selectOption("female");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Resting blood pressure").fill("126");
    await page.getByLabel("Serum cholesterol").fill("204");
    await page.getByLabel("Maximum heart rate achieved").fill("162");
    await page.getByLabel("ST depression").fill("0.8");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Chest pain type").selectOption("2");
    await page.getByLabel("Resting ECG").selectOption("0");
    await page.getByLabel("ST segment slope").selectOption("2");
    await page.getByLabel("Major vessels").selectOption("0");
    await page.getByLabel("Thallium stress test").selectOption("3");
    await expect(page.getByLabel("Save this prediction to my account history")).not.toBeChecked();
    await page.getByRole("button", { name: "Run Assessment" }).click();
    await page.waitForURL(/\/results(?:\?.*)?$/);
    await expect(page.getByRole("heading", { name: "Prediction result", exact: true })).toBeVisible();
    await expect.poll(async () => (await (await page.request.get("/api/history?analytics=1")).json() as { total: number }).total).toBe(countBefore);
    const temporaryMeasurements = await page.evaluate(() => sessionStorage.getItem("cardioai:last-assessment-input"));
    expect(temporaryMeasurements).toContain('"age":56');
    const lastPrediction = await page.evaluate(() => sessionStorage.getItem("cardioai:last-prediction"));
    expect(lastPrediction).toBeTruthy();
    capturedResultState = { lastPrediction: lastPrediction!, lastAssessmentInput: temporaryMeasurements! };

    const outsideRequests: string[] = [];
    const watchExternal = (request: import("@playwright/test").Request) => {
      try { if (new URL(request.url()).origin !== base.origin) outsideRequests.push(request.url()); } catch { /* ignore non-URL requests */ }
    };
    page.on("request", watchExternal);
    const currentPdf = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PDF Report" }).click();
    const currentDownload = await currentPdf;
    expect(currentDownload.suggestedFilename()).not.toContain("@");
    page.off("request", watchExternal);
    expect(outsideRequests).toEqual([]);

    for (const theme of ["light", "dark"] as const) {
      for (const viewport of [{ width: 1440, height: 1000, mode: `desktop-${theme}` }, { width: 390, height: 844, mode: `mobile-${theme}` }]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await applyTheme(page, theme);
        if (!capturedResultState) throw new Error("Current result state was not captured.");
        await page.evaluate((state) => {
          sessionStorage.setItem("cardioai:last-prediction", state.lastPrediction);
          sessionStorage.setItem("cardioai:last-assessment-input", state.lastAssessmentInput);
        }, capturedResultState);
        await page.goto("/results", { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("heading", { name: "Prediction result", exact: true })).toBeVisible();
        await page.waitForTimeout(250);
        await capture(page, "results", viewport.mode, "results");
        if (viewport.width === 1440 && theme === "light") {
          const violations = await checkA11y(page, "results");
          console.log(`A11Y summary results: ${violations.length} WCAG 2.1 A/AA findings`);
        }
        for (const route of screenshotRoutes) {
          await page.goto(route.path, { waitUntil: "domcontentloaded" });
          await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark).*/);
          if (route.name === "dashboard") {
            await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
            await expect(page.getByRole("status", { name: "Loading dashboard statistics" })).toHaveCount(0);
            if (viewport.width >= 1024) {
              await expect(page.locator("summary").filter({ hasText: "Taylor Morgan" })).toBeVisible();
            }
          }
          if (route.name === "assessment") await expect(page.getByRole("heading", { name: "Risk Assessment" })).toBeVisible();
          if (route.name === "history") await expect(page.getByText("2 matching records", { exact: true })).toBeVisible();
          if (route.name === "details") {
            await expect(page.getByRole("heading", { name: "Assessment details" })).toBeVisible();
            await expect(page.getByRole("status", { name: "Loading assessment details" })).toHaveCount(0);
            await expect(page.getByText("What this means", { exact: true })).toBeVisible();
          }
          if (route.name === "account") {
            await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
            await expect(page.getByText("Loading sessions…", { exact: true })).toHaveCount(0);
          }
          if (route.name === "privacy") await expect(page.getByRole("heading", { name: "Privacy & Safety" })).toBeVisible();
          await page.waitForTimeout(250);
          await capture(page, route.name, viewport.mode, route.name);
          if (viewport.width === 1440 && theme === "light" && ["dashboard", "assessment", "history", "details", "account", "privacy"].includes(route.name)) {
            const violations = await checkA11y(page, route.name);
            console.log(`A11Y summary ${route.name}: ${violations.length} WCAG 2.1 A/AA findings`);
          }
          if (route.name === "dashboard" && viewport.width === 1440 && theme === "light") {
            const timing = await page.evaluate(() => {
              const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
              return entry ? { dclMs: Math.round(entry.domContentLoadedEventEnd), loadMs: Math.round(entry.loadEventEnd) } : null;
            });
            if (timing) navigationLoads.push({ route: route.name, ...timing });
          }
        }

        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await applyTheme(page, theme);
        await prepareComparison(page);
        await capture(page, "comparison", viewport.mode, "comparison");
        if (viewport.width === 1440 && theme === "light") {
          const violations = await checkA11y(page, "comparison");
          console.log(`A11Y summary comparison: ${violations.length} WCAG 2.1 A/AA findings`);
        }
      }
    }

    // Verify a saved report from its owner and a touch-friendly mobile menu.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/history?record=${savedIds[0]}`, { waitUntil: "domcontentloaded" });
    const savedPdf = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PDF Report" }).click();
    expect((await savedPdf).suggestedFilename()).not.toContain("@");
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByRole("dialog", { name: "Navigation menu" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Navigation menu" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toBeFocused();

    // Check every requested viewport on the most layout-sensitive authenticated screens.
    const widths = [320, 360, 375, 390, 414, 768, 1024, 1280, 1440, 1920];
    const matrixRoutes = ["/dashboard", "/assessment", "/results", "/history", "/account", "/privacy"];
    for (const route of matrixRoutes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(100);
        const metrics = await page.evaluate(() => ({ innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }));
        expect(metrics.scrollWidth, `Horizontal overflow on ${route} at ${width}px`).toBeLessThanOrEqual(metrics.innerWidth + 1);
      }
    }
    await page.goto(`/history?record=${savedIds[0]}`, { waitUntil: "domcontentloaded" });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const metrics = await page.evaluate(() => ({ innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      if (metrics.scrollWidth > metrics.innerWidth + 1) {
        const offenders = await page.locator("body *").evaluateAll((elements) => elements
          .map((element) => {
            const rect = element.getBoundingClientRect();
            return { tag: element.tagName, className: typeof element.className === "string" ? element.className : "", text: element.textContent?.trim().slice(0, 90), left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width), scrollWidth: (element as HTMLElement).scrollWidth };
          })
          .filter((element) => element.right > window.innerWidth + 1 && element.width > 0)
          .sort((a, b) => a.left - b.left)
          .slice(0, 12));
        console.log(`History detail overflow elements at ${width}px: ${JSON.stringify(offenders)}`);
      }
      expect(metrics.scrollWidth, `History detail overflow at ${width}px`).toBeLessThanOrEqual(metrics.innerWidth + 1);
    }
    await prepareComparison(page);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const metrics = await page.evaluate(() => ({ innerWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      expect(metrics.scrollWidth, `History comparison overflow at ${width}px`).toBeLessThanOrEqual(metrics.innerWidth + 1);
    }

    // Dashboard chart remains readable at a compact width; the chart owns a text alternative.
    await page.setViewportSize({ width: 320, height: 820 });
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("img", { name: /Saved model estimated probabilities/ })).toBeVisible();
    await expect(page.getByText(/percent/).first()).toBeAttached();

    console.log(`PERFORMANCE sample: ${JSON.stringify(navigationLoads)}`);
    expect(serverErrors, "Production browser requests should not return server errors.").toEqual([]);
    expect(pageErrors, "Production pages should not have uncaught browser errors.").toEqual([]);

    // Starting a new assessment clears the short-lived browser-only measurement state.
    await page.goto("/assessment", { waitUntil: "domcontentloaded" });
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("cardioai:last-assessment-input"))).toBeNull();

    // Sign out clears all assessment session state; then sign back in to delete only this fixture account.
    await page.evaluate((input) => sessionStorage.setItem("cardioai:last-assessment-input", JSON.stringify({ createdAt: new Date().toISOString(), input })), INPUT);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    const profile = page.locator("summary").filter({ hasText: "Taylor Morgan" }).first();
    await profile.click();
    await page.getByRole("button", { name: "Sign Out" }).click();
    await page.waitForURL(/\/login(?:\?.*)?$/);
    expect(await page.evaluate(() => sessionStorage.getItem("cardioai:last-assessment-input"))).toBeNull();
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(/\/(?:dashboard)?(?:\?.*)?$/, { waitUntil: "commit", timeout: 30_000 });
    const finalSession = await page.request.get("/api/auth/get-session");
    expect((await finalSession.json() as { user?: { email?: string } }).user?.email).toBe(email);

    // Live client-side report generation must not create history; public/external requests were also watched.
    expect(navigationLoads.length).toBeGreaterThan(0);
  } finally {
    if (accountCreated) {
      try {
        loadEnvConfig(process.cwd());
        if (!process.env.DATABASE_URL) throw new Error("Database configuration unavailable");
        const sql = neon(process.env.DATABASE_URL);
        const users = await sql`SELECT id FROM auth_user WHERE email = ${email} AND name = ${"Taylor Morgan"}`;
        for (const user of users) {
          await sql`DELETE FROM assessment_history WHERE user_id = ${user.id}`;
          await sql`DELETE FROM auth_user WHERE id = ${user.id}`;
          await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${user.id}`}`;
        }
        console.log(`Cleaned ${users.length} synthetic UI test account(s) and their owned records.`);
      } catch {
        console.error("Synthetic UI account cleanup failed; database details withheld.");
      }
    }
  }
});
