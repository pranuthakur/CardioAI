import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import * as schema from "@/db/schema";
import { getDb } from "@/db";
import { isPasswordStrong } from "@/lib/auth/password-policy";

const database = getDb();
const secret = process.env.BETTER_AUTH_SECRET;
if (!database) throw new Error("Authentication requires DATABASE_URL to be configured.");
if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");

const baseURL = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const clientIpHeader = process.env.VERCEL === "1"
  ? "x-vercel-forwarded-for"
  : process.env.NODE_ENV === "production"
    ? process.env.BETTER_AUTH_IP_ADDRESS_HEADER?.trim().toLowerCase()
    : "x-forwarded-for";
const localTrustedOrigins = process.env.NODE_ENV === "production"
  ? []
  : ["http://localhost:3000", "http://127.0.0.1:3000"];

export const auth = betterAuth({
  appName: "CardioAI",
  baseURL,
  secret,
  logger: {
    // Better Auth database errors can include SQL bind parameters such as a
    // session token. Keep an operational signal without emitting details.
    level: "error",
    log: (level) => {
      if (level === "error") console.error("[Better Auth] Authentication operation failed; details omitted.");
    },
  },
  trustedOrigins: [...new Set([baseURL, ...localTrustedOrigins])],
  database: drizzleAdapter(database, {
    provider: "pg",
    transaction: false,
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    requireEmailVerification: false,
    resetPasswordTokenExpiresIn: 60 * 30,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const { sendPasswordResetEmail } = await import("@/lib/email/password-reset");
      await sendPasswordResetEmail({ email: user.email, name: user.name, url });
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "rateLimit",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 15 * 60, max: 3 },
      "/change-password": { window: 60, max: 5 },
      "/delete-user": { window: 60 * 60, max: 3 },
      "/update-user": { window: 60, max: 10 },
      "/revoke-session": { window: 60, max: 20 },
      "/revoke-sessions": { window: 60, max: 5 },
      "/revoke-other-sessions": { window: 60, max: 10 },
    },
  },
  account: { accountLinking: { enabled: false } },
  user: { deleteUser: { enabled: true } },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    ipAddress: {
      // Vercel overwrites its platform header. Elsewhere in production only
      // use an operator-configured trusted header; absent one, fail closed to
      // Better Auth's shared per-path rate-limit bucket.
      ipAddressHeaders: clientIpHeader ? [clientIpHeader] : [],
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/update-user") {
        const body = ctx.body as Record<string, unknown> | undefined;
        if (!body || Object.keys(body).some((key) => key !== "name") || typeof body.name !== "string") {
          throw new APIError("BAD_REQUEST", { message: "Only the account display name can be updated here." });
        }
        const name = body.name.trim();
        if (name.length < 2 || name.length > 100) throw new APIError("BAD_REQUEST", { message: "Enter a name between 2 and 100 characters." });
        body.name = name;
        return;
      }
      if (ctx.path === "/reset-password") {
        const body = ctx.body as Record<string, unknown> | undefined;
        if (typeof body?.newPassword !== "string" || !isPasswordStrong(body.newPassword)) {
          throw new APIError("BAD_REQUEST", { message: "Choose a stronger password with at least 12 characters." });
        }
        return;
      }
      if (ctx.path !== "/sign-in/email" && ctx.path !== "/sign-up/email") return;
      const body = ctx.body as Record<string, unknown> | undefined;
      if (!body || typeof body.email !== "string") return;
      body.email = body.email.trim().toLowerCase();
      if (ctx.path === "/sign-up/email") {
        if (body.privacyPolicyAccepted !== true) {
          throw new APIError("BAD_REQUEST", { message: "Please accept the privacy policy to create an account." });
        }
        if (typeof body.password !== "string" || !isPasswordStrong(body.password)) {
          throw new APIError("BAD_REQUEST", { message: "Choose a stronger password with at least 12 characters." });
        }
        if (typeof body.name !== "string") {
          throw new APIError("BAD_REQUEST", { message: "Enter your full name." });
        }
        const name = body.name.trim();
        if (name.length < 2 || name.length > 100) {
          throw new APIError("BAD_REQUEST", { message: "Enter a name between 2 and 100 characters." });
        }
        body.name = name;
      }
    }),
  },
});
