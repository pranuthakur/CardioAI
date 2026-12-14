import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/server", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/db/queries", () => {
  class DbUnavailableError extends Error {}
  return {
    DbUnavailableError,
    listAssessments: vi.fn(),
    searchAssessments: vi.fn(),
    getAssessmentAnalytics: vi.fn(),
    deleteAllAssessments: vi.fn(),
    getAssessment: vi.fn(),
    deleteAssessment: vi.fn(),
  };
});

import { getCurrentUser } from "@/lib/auth/server";
import { GET, DELETE } from "@/app/api/history/route";
import { GET as GET_ONE, DELETE as DELETE_ONE } from "@/app/api/history/[id]/route";
import {
  deleteAllAssessments,
  deleteAssessment,
  getAssessment,
  getAssessmentAnalytics,
  listAssessments,
  searchAssessments,
  DbUnavailableError,
} from "@/lib/db/queries";

const mockCurrentUser = vi.mocked(getCurrentUser);
const mockList = vi.mocked(listAssessments);
const mockSearch = vi.mocked(searchAssessments);
const mockAnalytics = vi.mocked(getAssessmentAnalytics);
const mockDeleteAll = vi.mocked(deleteAllAssessments);
const mockGet = vi.mocked(getAssessment);
const mockDelete = vi.mocked(deleteAssessment);
const USER = { id: "user-1", name: "Test User", email: "test@example.test" };
const VALID_ID = "123e4567-e89b-42d3-a456-426614174000";
const sameOrigin = { "sec-fetch-site": "same-origin" };

function historyReq(url: string, headers: Record<string, string> = {}) {
  return new NextRequest(url, { headers });
}

function idCtx(id: string) {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCurrentUser.mockResolvedValue(USER);
});

describe("GET /api/history", () => {
  it("requires authentication and does not query history when signed out", async () => {
    mockCurrentUser.mockResolvedValueOnce(null);
    const res = await GET(historyReq("http://localhost/api/history"));
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("unauthorized");
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(mockList).not.toHaveBeenCalled();
  });

  it("returns only the signed-in user's paginated history", async () => {
    mockList.mockResolvedValue({
      items: [{
        id: VALID_ID,
        predictedClass: 1,
        probability: 0.7,
        riskCategory: "high",
        modelName: "CardioAI",
        modelVersion: "1.0.0",
        createdAt: "2026-12-12T00:00:00.000Z",
      }],
      total: 1,
    });
    const res = await GET(historyReq("http://localhost/api/history?limit=10&offset=0"));
    expect(res.status).toBe(200);
    expect((await res.json()).items).toHaveLength(1);
    expect(mockList).toHaveBeenCalledWith("user-1", { limit: 10, offset: 0 });
  });

  it("rejects malformed pagination before querying", async () => {
    const res = await GET(historyReq("http://localhost/api/history?limit=nope"));
    expect(res.status).toBe(400);
    expect(mockList).not.toHaveBeenCalled();
  });

  it("returns 503 when the database is not configured", async () => {
    mockList.mockRejectedValue(new DbUnavailableError());
    const res = await GET(historyReq("http://localhost/api/history"));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("db_not_configured");
  });
});

describe("GET /api/history?analytics=1", () => {
  it("requires authentication and does not query analytics when signed out", async () => {
    mockCurrentUser.mockResolvedValueOnce(null);
    const res = await GET(historyReq("http://localhost/api/history?analytics=1"));
    expect(res.status).toBe(401);
    expect(mockAnalytics).not.toHaveBeenCalled();
  });

  it("returns account-scoped analytics for the signed-in user", async () => {
    const analytics = {
      total: 2,
      latest: null,
      averageProbability: 0.4,
      distribution: { low: 2 },
      trend: [],
      recent: [],
    };
    mockAnalytics.mockResolvedValue(analytics);
    const res = await GET(historyReq("http://localhost/api/history?analytics=1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(analytics);
    expect(mockAnalytics).toHaveBeenCalledWith("user-1");
  });
});

describe("GET /api/history filtered queries", () => {
  it("passes validated filters scoped to the signed-in account", async () => {
    mockSearch.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 10 });
    const res = await GET(
      historyReq(
        "http://localhost/api/history?page=2&q=cardio&risk=low&from=2026-01-01&to=2026-01-31&sort=highest"
      )
    );
    expect(res.status).toBe(200);
    expect(mockSearch).toHaveBeenCalledWith("user-1", {
      page: 2,
      pageSize: 10,
      q: "cardio",
      risk: "low",
      sort: "highest",
      from: new Date("2026-01-01T00:00:00.000Z"),
      to: new Date("2026-01-31T23:59:59.999Z"),
    });
  });

  it("rejects invalid filter parameters before querying", async () => {
    const cases = [
      "page=0",
      "page=10001",
      "page=abc",
      "q=" + "x".repeat(81),
      "risk=medium",
      "sort=alphabetical",
      "from=not-a-date",
      "to=2026-02-30",
      "from=2026-02-01&to=2026-01-01",
    ];
    for (const query of cases) {
      const res = await GET(historyReq(`http://localhost/api/history?${query}`));
      expect(res.status, query).toBe(400);
      expect((await res.json()).error).toBe("invalid_query");
    }
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it("requires authentication for filtered queries", async () => {
    mockCurrentUser.mockResolvedValueOnce(null);
    const res = await GET(historyReq("http://localhost/api/history?page=1&risk=high"));
    expect(res.status).toBe(401);
    expect(mockSearch).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/history", () => {
  it("rejects cross-origin requests", async () => {
    const res = await DELETE(historyReq("http://localhost/api/history", { "sec-fetch-site": "cross-site" }));
    expect(res.status).toBe(403);
    expect(mockDeleteAll).not.toHaveBeenCalled();
  });

  it("clears only the authenticated user's records", async () => {
    mockDeleteAll.mockResolvedValue(3);
    const res = await DELETE(historyReq("http://localhost/api/history", sameOrigin));
    expect(res.status).toBe(200);
    expect((await res.json()).deleted).toBe(3);
    expect(mockDeleteAll).toHaveBeenCalledWith("user-1");
  });
});

describe("GET /api/history/[id]", () => {
  it("rejects invalid ids", async () => {
    const res = await GET_ONE(historyReq("http://localhost/api/history/x"), idCtx("not-a-uuid"));
    expect(res.status).toBe(400);
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("does not expose a record owned by another account", async () => {
    mockGet.mockResolvedValue(null);
    const res = await GET_ONE(historyReq(`http://localhost/api/history/${VALID_ID}`), idCtx(VALID_ID));
    expect(res.status).toBe(404);
    expect(mockGet).toHaveBeenCalledWith("user-1", VALID_ID);
  });

  it("returns an owned record", async () => {
    mockGet.mockResolvedValue({
      id: VALID_ID,
      predictedClass: 0,
      probability: 0.2,
      riskCategory: "low",
      modelName: "CardioAI",
      modelVersion: "1.0.0",
      createdAt: "2026-12-12T00:00:00.000Z",
    });
    const res = await GET_ONE(historyReq(`http://localhost/api/history/${VALID_ID}`), idCtx(VALID_ID));
    expect(res.status).toBe(200);
    expect((await res.json()).item.id).toBe(VALID_ID);
  });
});

describe("DELETE /api/history/[id]", () => {
  it("rejects cross-origin deletes", async () => {
    const res = await DELETE_ONE(
      historyReq(`http://localhost/api/history/${VALID_ID}`, { "sec-fetch-site": "cross-site" }),
      idCtx(VALID_ID)
    );
    expect(res.status).toBe(403);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("deletes only a record owned by the authenticated account", async () => {
    mockDelete.mockResolvedValue(true);
    const res = await DELETE_ONE(
      historyReq(`http://localhost/api/history/${VALID_ID}`, sameOrigin),
      idCtx(VALID_ID)
    );
    expect(res.status).toBe(200);
    expect(mockDelete).toHaveBeenCalledWith("user-1", VALID_ID);
  });

  it("returns 404 when the record does not belong to this account", async () => {
    mockDelete.mockResolvedValue(false);
    const res = await DELETE_ONE(
      historyReq(`http://localhost/api/history/${VALID_ID}`, sameOrigin),
      idCtx(VALID_ID)
    );
    expect(res.status).toBe(404);
    expect(mockDelete).toHaveBeenCalledWith("user-1", VALID_ID);
  });
});
