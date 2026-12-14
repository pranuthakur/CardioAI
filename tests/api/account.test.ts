import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  listSessions: vi.fn(),
  handler: vi.fn(),
  getDb: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: "test-session" }) }));
vi.mock("@/lib/auth/auth", () => ({ auth: { api: { getSession: mocks.getSession, listSessions: mocks.listSessions }, handler: mocks.handler } }));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));

import { GET, POST } from "@/app/api/account/route";

const ownSession = { user: { id: "user-1", name: "Test User", email: "test@example.test" }, session: { id: "session-current" } };

function request(body: unknown, headers = new Headers({ Origin: "http://localhost:3000", "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" })) {
  return new NextRequest("http://localhost:3000/api/account", { method: "POST", headers, body: JSON.stringify(body) });
}

beforeEach(() => { vi.clearAllMocks(); });

describe("account API", () => {
  it("returns a private structured 401 without an authenticated session", async () => {
    mocks.getSession.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns only safe account/session fields and never returns session tokens", async () => {
    const createdAt = new Date("2024-02-03T04:05:00Z");
    mocks.getSession.mockResolvedValue(ownSession);
    mocks.listSessions.mockResolvedValue([{ id: "session-current", token: "never-return-this", createdAt, updatedAt: createdAt, expiresAt: createdAt }]);
    const limit = vi.fn().mockResolvedValue([{ createdAt }]);
    mocks.getDb.mockReturnValue({ select: () => ({ from: () => ({ where: () => ({ limit }) }) }) });
    const response = await GET();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.user).toEqual({ name: "Test User", email: "test@example.test", createdAt: createdAt.toISOString() });
    expect(JSON.stringify(body)).not.toContain("user-1");
    expect(body.currentSessionId).toBe("session-current");
    expect(body.sessions[0]).not.toHaveProperty("token");
    expect(JSON.stringify(body)).not.toContain("never-return-this");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("rejects cross-origin mutations", async () => {
    const response = await POST(request({ action: "revoke-all" }, new Headers({ "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" })));
    expect(response.status).toBe(403);
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("rejects invalid profile input and unauthenticated changes", async () => {
    mocks.getSession.mockResolvedValue(null);
    const unauthenticated = await POST(request({ action: "profile", name: "New Name" }));
    expect(unauthenticated.status).toBe(401);
    mocks.getSession.mockResolvedValue(ownSession);
    const invalid = await POST(request({ action: "profile", name: "x" }));
    expect(invalid.status).toBe(400);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("cannot revoke a session not listed for the authenticated user", async () => {
    mocks.getSession.mockResolvedValue(ownSession);
    mocks.listSessions.mockResolvedValue([{ id: "session-current", token: "private-token" }]);
    const response = await POST(request({ action: "revoke-session", sessionId: "another-users-session" }));
    expect(response.status).toBe(404);
    expect(mocks.handler).not.toHaveBeenCalled();
  });

  it("cleans the account-scoped prediction limit after account deletion", async () => {
    mocks.getSession.mockResolvedValue(ownSession);
    mocks.handler.mockResolvedValue(Response.json({ success: true }));
    const where = vi.fn().mockResolvedValue([]);
    mocks.getDb.mockReturnValue({ delete: () => ({ where }) });
    const response = await POST(request({ action: "delete-account", currentPassword: "current-password", confirmation: "DELETE" }));
    expect(response.status).toBe(200);
    expect(where).toHaveBeenCalledOnce();
  });
});
