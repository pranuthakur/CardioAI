import { describe, expect, it } from "vitest";
import { isSameOriginMutation } from "@/lib/security/csrf";

function req(headers: Record<string, string>, url = "http://localhost:3000/api/history") {
  return new Request(url, { method: "DELETE", headers });
}

describe("CSRF same-origin guard", () => {
  it("accepts Sec-Fetch-Site: same-origin", () => {
    expect(isSameOriginMutation(req({ "sec-fetch-site": "same-origin" }))).toBe(true);
  });

  it("accepts Sec-Fetch-Site: none (direct navigation/top-level)", () => {
    expect(isSameOriginMutation(req({ "sec-fetch-site": "none" }))).toBe(true);
  });

  it("rejects cross-site fetch metadata", () => {
    expect(isSameOriginMutation(req({ "sec-fetch-site": "cross-site" }))).toBe(false);
  });

  it("accepts matching Origin header", () => {
    expect(
      isSameOriginMutation(
        req({ origin: "http://localhost:3000", host: "localhost:3000" })
      )
    ).toBe(true);
  });

  it("rejects foreign Origin header", () => {
    expect(
      isSameOriginMutation(
        req({ origin: "https://evil.example", host: "localhost:3000" })
      )
    ).toBe(false);
  });

  it("falls back to Referer when no Origin/Sec-Fetch-Site", () => {
    expect(
      isSameOriginMutation(
        req({ referer: "http://localhost:3000/history", host: "localhost:3000" })
      )
    ).toBe(true);
  });

  it("rejects requests with no origin signals", () => {
    expect(isSameOriginMutation(req({}))).toBe(false);
  });
});
