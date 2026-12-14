import { beforeEach, describe, expect, it, vi } from "vitest";

const { postHandler } = vi.hoisted(() => ({ postHandler: vi.fn() }));
vi.mock("better-auth/next-js", () => ({ toNextJsHandler: () => ({ GET: vi.fn(), POST: postHandler, PATCH: postHandler, PUT: postHandler, DELETE: postHandler }) }));
vi.mock("@/lib/auth/auth", () => ({ auth: {} }));

import { POST } from "@/app/api/auth/[...all]/route";

function request(body: string | undefined, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin", ...headers },
    body,
  });
}

describe("Better Auth route boundary", () => {
  beforeEach(() => { vi.clearAllMocks(); postHandler.mockResolvedValue(Response.json({ ok: true })); });

  it("rejects oversized streamed auth bodies before dispatch", async () => {
    const response = await POST(request(JSON.stringify({ password: "x".repeat(17_000) })));
    expect(response.status).toBe(413);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(postHandler).not.toHaveBeenCalled();
  });

  it("rejects malformed auth JSON", async () => {
    const response = await POST(request("not-json"));
    expect(response.status).toBe(400);
    expect(postHandler).not.toHaveBeenCalled();
  });

  it("forwards bounded JSON after same-origin validation", async () => {
    const response = await POST(request(JSON.stringify({ email: "user@example.test" })));
    expect(response.status).toBe(200);
    expect(postHandler).toHaveBeenCalledOnce();
    const forwarded = postHandler.mock.calls[0][0] as Request;
    expect(await forwarded.json()).toEqual({ email: "user@example.test" });
  });

  it("allows bodyless Better Auth operations such as sign-out", async () => {
    const response = await POST(request(undefined));
    expect(response.status).toBe(200);
    expect(await (postHandler.mock.calls[0][0] as Request).json()).toEqual({});
  });
});
