import { describe, expect, it } from "vitest";
import { isPasswordStrong, passwordsMatch } from "@/lib/auth/password-policy";
import { safeRedirectTarget } from "@/lib/auth/safe-path";

describe("authentication policies", () => {
  it("accepts sufficiently varied passwords and long passphrases", () => {
    expect(isPasswordStrong("F1ne!Passphrase" )).toBe(true);
    expect(isPasswordStrong("correct horse battery staple" )).toBe(true);
  });

  it("rejects short, low-variety, and overlong passwords", () => {
    expect(isPasswordStrong("password" )).toBe(false);
    expect(isPasswordStrong("abcdefghijkl" )).toBe(false);
    expect(isPasswordStrong("A1!" + "x".repeat(126))).toBe(false);
  });

  it("only accepts safe root-relative redirects", () => {
    expect(safeRedirectTarget("/assessment?step=2")).toBe("/assessment?step=2");
    expect(safeRedirectTarget("https://example.com")).toBe("/dashboard");
    expect(safeRedirectTarget("//example.com")).toBe("/dashboard");
    expect(safeRedirectTarget("/\\\\example.com")).toBe("/dashboard");
  });

  it("requires matching password confirmation", () => {
    expect(passwordsMatch("Clinical!Pulse2026", "Clinical!Pulse2026")).toBe(true);
    expect(passwordsMatch("Clinical!Pulse2026", "Clinical!Pulse2025")).toBe(false);
  });
});
