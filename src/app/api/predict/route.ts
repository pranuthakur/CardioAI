import { z } from "zod";
import { assessmentInputSchema } from "@/features/assessment/schema";
import type { PredictionResult, RiskLevel } from "@/types";
import { isSameOriginMutation } from "@/lib/security/csrf";
import { getCurrentUser } from "@/lib/auth/server";
import { insertAssessment } from "@/lib/db/queries";
import { privateJson, unauthorizedJson } from "@/lib/http/responses";
import { readBoundedJson } from "@/lib/http/request";
import { consumeUserLimit } from "@/lib/security/rate-limit";

const UPSTREAM_TIMEOUT_MS = 10_000;
const requestSchema = z.object({
  input: assessmentInputSchema,
  saveToHistory: z.boolean().default(false),
});

interface ServicePrediction {
  predicted_class: number;
  probability: number;
  risk_category: "low" | "high";
}

interface ServiceResponse {
  success: boolean;
  prediction: ServicePrediction;
  model: { name: string; version: string; algorithm?: string | null };
  disclaimer?: string;
}

function isServiceResponse(value: unknown): value is ServiceResponse {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  const p = v.prediction as Record<string, unknown> | undefined;
  return (
    v.success === true &&
    typeof p === "object" &&
    p !== null &&
    (p.predicted_class === 0 || p.predicted_class === 1) &&
    typeof p.probability === "number" &&
    p.probability >= 0 &&
    p.probability <= 1 &&
    (p.risk_category === "low" || p.risk_category === "high") &&
    typeof (v.model as Record<string, unknown> | undefined)?.name === "string" &&
    typeof (v.model as Record<string, unknown> | undefined)?.version === "string"
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedJson();
  if (!isSameOriginMutation(request)) {
    return privateJson(
      { error: "forbidden", message: "Cross-origin request rejected." },
      403
    );
  }

  try {
    if (!(await consumeUserLimit(`api:predict:${user.id}`, 10, 15 * 60 * 1000))) {
      return privateJson({ error: "rate_limited", message: "Prediction limit reached. Try again in about 15 minutes." }, 429);
    }
  } catch {
    return privateJson({ error: "rate_limit_unavailable", message: "Prediction is temporarily unavailable." }, 503);
  }

  const body = await readBoundedJson(request);
  if (!body.ok) return privateJson({ error: body.reason, message: body.reason === "too_large" ? "Request body exceeds the allowed size." : "Request body must be valid JSON." }, body.reason === "too_large" ? 413 : 400);

  const parsed = requestSchema.safeParse(body.value);
  if (!parsed.success) {
    return privateJson(
      {
        error: "validation_failed",
        message: "Assessment input failed validation.",
        issues: parsed.error.issues.map((issue) => ({
          field: issue.path[0] === "input" ? issue.path.slice(1).join(".") : issue.path.join("."),
          message: issue.message,
        })),
      },
      422
    );
  }

  const mlServiceUrl = process.env.ML_SERVICE_URL;
  const mlServiceApiKey = process.env.ML_SERVICE_API_KEY;
  if (!mlServiceUrl || !mlServiceApiKey) {
    return privateJson(
      {
        error: "service_not_configured",
        message: "The authenticated prediction service is not configured.",
      },
      503
    );
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${mlServiceUrl.replace(/\/$/, "")}/predict`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${mlServiceApiKey}`,
      },
      body: JSON.stringify(parsed.data.input),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    return privateJson(
      {
        error: isTimeout ? "upstream_timeout" : "upstream_unreachable",
        message: isTimeout
          ? "The prediction service did not respond in time."
          : "The prediction service is unreachable.",
      },
      isTimeout ? 504 : 503
    );
  }

  if (upstream.status === 503) {
    return privateJson(
      { error: "model_unavailable", message: "The prediction model is not available." },
      503
    );
  }
  if (!upstream.ok) {
    return privateJson(
      { error: "upstream_error", message: "Prediction service rejected the request." },
      502
    );
  }

  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return privateJson(
      { error: "invalid_upstream_response", message: "Prediction service returned malformed JSON." },
      502
    );
  }
  if (!isServiceResponse(payload)) {
    return privateJson(
      { error: "invalid_upstream_response", message: "Prediction service returned an unexpected payload." },
      502
    );
  }

  const result: PredictionResult = {
    riskLevel: payload.prediction.risk_category as RiskLevel,
    probability: payload.prediction.probability,
    modelVersion: `${payload.model.name}@${payload.model.version}`,
    predictedAt: new Date().toISOString(),
    predictedClass: payload.prediction.predicted_class,
    persisted: false,
    saveRequested: parsed.data.saveToHistory,
  };

  if (parsed.data.saveToHistory) {
    try {
      const [modelName, ...versionParts] = result.modelVersion.split("@");
      const { item } = await insertAssessment({
        userId: user.id,
        predictedClass: payload.prediction.predicted_class,
        probability: payload.prediction.probability,
        riskCategory: payload.prediction.risk_category,
        modelName: modelName || payload.model.name,
        modelVersion: versionParts.join("@") || payload.model.version,
      });
      result.persisted = true;
      result.recordId = item.id;
    } catch {
      // Deliver the genuine model output even if optional history storage fails.
      result.persisted = false;
    }
  }

  return privateJson(result);
}
