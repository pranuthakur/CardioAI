import { expect, test } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import { neon } from "@neondatabase/serverless";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3001";
const PASSWORD = "Synthetic-Footer-Visual!2026";
const SCREENSHOT_DIR = path.resolve("test-results/footer-visual");

test("shared footer credit is singular, aligned, and theme-safe", async ({ page }) => {
  test.setTimeout(90_000);
  const base = new URL(BASE_URL);
  const email = `phase13-footer-${randomUUID()}@example.test`;
  let accountCreated = false;

  try {
    await mkdir(SCREENSHOT_DIR, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 900 });

    for (const [theme, screen] of [
      ["light", "desktop"],
      ["dark", "desktop"],
      ["light", "mobile"],
      ["dark", "mobile"],
    ] as const) {
      await page.setViewportSize(screen === "desktop" ? { width: 1440, height: 900 } : { width: 390, height: 844 });
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.evaluate((value) => {
        localStorage.setItem("cardioai-theme", value);
        document.documentElement.classList.toggle("dark", value === "dark");
      }, theme);
      await page.reload({ waitUntil: "domcontentloaded" });
      const footer = page.locator("footer");
      await expect(footer).toHaveCount(1);
      await expect(footer.getByText("Arjun Manoj Nawale", { exact: true })).toHaveCount(1);
      await expect(footer.locator("nav[aria-label='Footer'] a")).toHaveCount(4);
      await expect(footer.getByText("Arjun Manoj Nawale", { exact: true })).toHaveClass(/text-brand-300/);
      await footer.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `login-${screen}-${theme}.png`) });

      const geometry = await footer.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, screenWidth: window.innerWidth };
      });
      expect(geometry.right).toBeLessThanOrEqual(geometry.screenWidth + 1);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    const signup = await page.request.post("/api/auth/sign-up/email", {
      headers: { Origin: process.env.PLAYWRIGHT_ORIGIN ?? base.origin, "Sec-Fetch-Site": "same-origin" },
      data: { name: "Jamie Rowan", email, password: PASSWORD, privacyPolicyAccepted: true },
    });
    expect(signup.status()).toBe(200);
    accountCreated = true;

    for (const [theme, screen] of [
      ["light", "desktop"],
      ["dark", "desktop"],
      ["light", "mobile"],
      ["dark", "mobile"],
    ] as const) {
      await page.setViewportSize(screen === "desktop" ? { width: 1440, height: 900 } : { width: 390, height: 844 });
      await page.evaluate((value) => {
        localStorage.setItem("cardioai-theme", value);
        document.documentElement.classList.toggle("dark", value === "dark");
      }, theme);
      await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
      const footer = page.locator("footer");
      await expect(footer).toHaveCount(1);
      await expect(footer.getByText("Arjun Manoj Nawale", { exact: true })).toHaveCount(1);
      await expect(footer.locator("nav[aria-label='Footer'] a")).toHaveCount(4);
      await footer.scrollIntoViewIfNeeded();
      if (screen === "mobile") {
        const finalTag = await footer.getByText("Vercel", { exact: true }).boundingBox();
        const quickNav = await page.getByRole("navigation", { name: "Quick navigation" }).boundingBox();
        expect(finalTag).not.toBeNull();
        expect(quickNav).not.toBeNull();
        if (!finalTag || !quickNav) throw new Error("Mobile footer or quick navigation was not rendered.");
        expect(finalTag.y + finalTag.height).toBeLessThan(quickNav.y);
      }
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `dashboard-${screen}-${theme}.png`) });
      const footerPaddingLeft = await footer.evaluate((element) => getComputedStyle(element).paddingLeft);
      expect(footerPaddingLeft).toBe(screen === "desktop" ? "256px" : "0px");
      const geometry = await footer.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { right: rect.right, screenWidth: window.innerWidth };
      });
      expect(geometry.right).toBeLessThanOrEqual(geometry.screenWidth + 1);
    }

    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => localStorage.removeItem("cardioai-theme"));
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect.poll(() => page.locator("html").evaluate((element) => element.classList.contains("dark"))).toBe(true);
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(() => page.locator("html").evaluate((element) => element.classList.contains("dark"))).toBe(false);
  } finally {
    if (accountCreated) {
      try {
        loadEnvConfig(process.cwd());
        if (!process.env.DATABASE_URL) throw new Error("Database configuration unavailable");
        const sql = neon(process.env.DATABASE_URL);
        const users = await sql`SELECT id FROM auth_user WHERE email LIKE ${"phase13-footer-%@example.test"} AND name = ${"Jamie Rowan"}`;
        for (const user of users) {
          await sql`DELETE FROM assessment_history WHERE user_id = ${user.id}`;
          await sql`DELETE FROM auth_user WHERE id = ${user.id}`;
          await sql`DELETE FROM auth_rate_limit WHERE key = ${`api:predict:${user.id}`}`;
        }
        console.log(`Cleaned ${users.length} synthetic footer test account(s).`);
      } catch {
        console.error("Synthetic footer account cleanup failed; database details withheld.");
      }
    }
  }
});
