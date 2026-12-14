import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/db/queries", () => ({ insertAssessment: vi.fn() }));
vi.mock("@/lib/security/rate-limit", () => ({ consumeUserLimit: vi.fn() }));

import { getCurrentUser } from "@/lib/auth/server";
import { POST } from "@/app/api/predict/route";
import { insertAssessment } from "@/lib/db/queries";
import { consumeUserLimit } from "@/lib/security/rate-limit";

const mockCurrentUser = vi.mocked(getCurrentUser);
const mockInsert = vi.mocked(insertAssessment);
const mockLimit = vi.mocked(consumeUserLimit);
const USER = { id: "user-1", name: "Test User", email: "test@example.test" };

const VALID_INPUT = {
  age: 63,
  sex: "male",
  cp: 1,
  trestbps: 145,
  chol: 233,
  fbs: true,
  restecg: 2,
  thalach: 150,
  exang: false,
  oldpeak: 2.3,
  slope: 3,
  ca: 0,
  thal: 6,
};

const SERVICE_RESPONSE = {
  success: true,
  prediction: { predicted_class: 1, probability: 0.83, risk_category: "high" },
  model: { name: "CardioAI", version: "1.0.0", algorithm: "logistic_regression" },
  disclaimer: "Educational purposes only.",
};

function predictReq(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/predict", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mockCurrentUser.mockResolvedValue(USER);
  mockLimit.mockResolvedValue(true);
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ML_SERVICE_URL", "http://ml.test");
  vi.stubEnv("ML_SERVICE_API_KEY", "test-inference-key");
});

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/predict", () => {
  it("requires an authenticated user before validating or calling the model", async () => {
    mockCurrentUser.mockResolvedValueOnce(null);
    const res = await POST(predictReq({ input: VALID_INPUT }));
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("unauthorized");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("returns a real result without saving when the user did not opt in", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(SERVICE_RESPONSE), { status: 200 }));
    const res = await POST(predictReq({ input: VALID_INPUT, saveToHistory: false }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.riskLevel).toBe("high");
    expect(body.probability).toBe(0.83);
    expect(body.persisted).toBe(false);
    expect(body.saveRequested).toBe(false);
    expect(mockInsert).not.toHaveBeenCalled();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://ml.test/predict");
    expect(new Headers(options.headers).get("authorization")).toBe("Bearer test-inference-key");
    expect(options.body).toBe(JSON.stringify(VALID_INPUT));
  });

  it("saves only the model outcome under the authenticated account after opt-in", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(SERVICE_RESPONSE), { status: 200 }));
    mockInsert.mockResolvedValue({
      item: {
        id: "rec-1",
        predictedClass: 1,
        probability: 0.83,
        riskCategory: "high",
        modelName: "CardioAI",
        modelVersion: "1.0.0",
        createdAt: "2026-12-12T00:00:00.000Z",
      },
      duplicate: false,
    });

    const res = await POST(predictReq({ input: VALID_INPUT, saveToHistory: true }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.persisted).toBe(true);
    expect(body.saveRequested).toBe(true);
    expect(body.recordId).toBe("rec-1");
    expect(mockInsert).toHaveBeenCalledWith({
      userId: "user-1",
      predictedClass: 1,
      probability: 0.83,
      riskCategory: "high",
      modelName: "CardioAI",
      modelVersion: "1.0.0",
    });
    const inserted = mockInsert.mock.calls[0][0];
    expect("input" in inserted).toBe(false);
    expect("age" in inserted).toBe(false);
  });

  it("still returns the genuine prediction when optional history storage fails", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(SERVICE_RESPONSE), { status: 200 }));
    mockInsert.mockRejectedValue(new Error("db down"));
    const res = await POST(predictReq({ input: VALID_INPUT, saveToHistory: true }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.persisted).toBe(false);
    expect(body.saveRequested).toBe(true);
    expect(body.probability).toBe(0.83);
  });

  it("does not call the model for invalid input", async () => {
    const res = await POST(predictReq({ input: { age: 5 }, saveToHistory: false }));
    expect(res.status).toBe(422);
    expect(mockInsert).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized JSON before contacting the prediction service", async () => {
    const req = predictReq(" ".repeat(16 * 1024 + 1));
    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not save when the upstream service fails", async () => {
    fetchMock.mockResolvedValue(new Response("err", { status: 500 }));
    const res = await POST(predictReq({ input: VALID_INPUT, saveToHistory: true }));
    expect(res.status).toBe(502);
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("fails closed when server-to-server credentials are missing", async () => {
    vi.stubEnv("ML_SERVICE_API_KEY", "");
    const res = await POST(predictReq({ input: VALID_INPUT }));
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects cross-origin predictions for authenticated users", async () => {
    const res = await POST(
      predictReq({ input: VALID_INPUT }, { "sec-fetch-site": "cross-site" })
    );
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 429 when the distributed per-account prediction limit is exhausted", async () => {
    mockLimit.mockResolvedValueOnce(false);
    const res = await POST(predictReq({ input: VALID_INPUT }));
    expect(res.status).toBe(429);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
