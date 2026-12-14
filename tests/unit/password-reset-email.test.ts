import { describe, expect, it } from "vitest";
import { passwordResetEmailHtml, passwordResetEmailText } from "@/lib/email/password-reset";

describe("password reset email", () => {
  it("escapes the recipient name and contains the secure link and expiry", () => {
    const html = passwordResetEmailHtml("<script>alert(1)</script>", "https://cardio.example/api/auth/reset-password/token");
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("expires in 30 minutes");
    expect(html).toContain("https://cardio.example/api/auth/reset-password/token");
    expect(html).not.toContain("medical measurements");
  });

  it("provides a plain-text alternative with ignore instructions", () => {
    const text = passwordResetEmailText("Test User", "https://cardio.example/reset");
    expect(text).toContain("Test User");
    expect(text).toContain("https://cardio.example/reset");
    expect(text).toContain("ignore this email");
  });
});
