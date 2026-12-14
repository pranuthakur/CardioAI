const APP_URL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
type ResetMail = { email: string; name: string; url: string };
type TestTransport = (mail: ResetMail) => Promise<void>;
let testTransport: TestTransport | undefined;

export function isPasswordRecoveryEmailEnabled() {
  if (process.env.PASSWORD_RECOVERY_EMAIL_ENABLED?.trim().toLowerCase() !== "true") return false;
  if (!process.env.RESEND_API_KEY?.trim()) return false;

  const sender = process.env.EMAIL_FROM?.trim() ?? "";
  const address = sender.match(/<([^<>]+)>/)?.[1] ?? sender;
  const domain = address.split("@").at(-1)?.toLowerCase();
  if (!domain || !address.includes("@") || domain === "resend.dev" || domain.endsWith(".example") || domain === "localhost") return false;
  return true;
}

export function setPasswordResetTestTransport(transport: TestTransport | undefined) {
  if (process.env.NODE_ENV !== "test") throw new Error("Test email transport is available only in test mode.");
  testTransport = transport;
}

export function passwordResetEmailHtml(name: string, resetUrl: string) {
  const safeName = name.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a"><table role="presentation" width="100%"><tr><td align="center" style="padding:32px 12px"><table role="presentation" width="600" style="max-width:600px;background:#fff;border-radius:16px;padding:32px"><tr><td><p style="color:#1f426c;font-size:22px;font-weight:bold">CardioAI</p><p>Heart Disease Risk Prediction System · Smart Heart Risk Prediction</p><h1 style="font-size:22px">Reset your password</h1><p>Hello ${safeName},</p><p>We received a request to reset the password for your CardioAI account. This link expires in 30 minutes and can be used once.</p><p style="margin:28px 0"><a href="${resetUrl}" style="background:#1f426c;color:#fff;text-decoration:none;padding:14px 22px;border-radius:8px">Reset Password</a></p><p>If the button does not work, use this secure link:<br><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, ignore this email. Your password will not change.</p><hr><p style="font-size:12px;color:#64748b">CardioAI is an academic educational project, not a medical service. No health measurements or assessment results are included in this email.</p></td></tr></table></td></tr></table></body></html>`;
}

export function passwordResetEmailText(name: string, resetUrl: string) {
  return `CardioAI — Smart Heart Risk Prediction\n\nHello ${name},\n\nWe received a request to reset your CardioAI password. This secure link expires in 30 minutes and can be used once:\n${resetUrl}\n\nIf you did not request this, ignore this email. Your password will not change.\n\nCardioAI is an academic educational project, not a medical service.`;
}

export async function sendPasswordResetEmail({ email, name, url }: { email: string; name: string; url: string }) {
  const trusted = new URL(APP_URL);
  const reset = new URL(url);
  if (reset.origin !== trusted.origin || !reset.pathname.startsWith("/api/auth/reset-password/")) throw new Error("Invalid password recovery URL.");
  if (process.env.NODE_ENV === "test" && testTransport) {
    await testTransport({ email, name, url: reset.href });
    return;
  }
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!isPasswordRecoveryEmailEnabled() || !key || !from) throw new Error("Password recovery email is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [email], subject: "Reset your CardioAI password", html: passwordResetEmailHtml(name, reset.href), text: passwordResetEmailText(name, reset.href) }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Password recovery email provider returned ${response.status}.`);
}
