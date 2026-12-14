import { NextRequest } from "next/server";
import { isSameOriginMutation } from "@/lib/security/csrf";
import { getCurrentUser } from "@/lib/auth/server";
import {
  DbUnavailableError,
  deleteAllAssessments,
  listAssessments,
  searchAssessments,
  getAssessmentAnalytics,
} from "@/lib/db/queries";
import { privateJson, unauthorizedJson } from "@/lib/http/responses";

function dbError(err: unknown) {
  if (err instanceof DbUnavailableError) {
    return privateJson(
      { error: "db_not_configured", message: "History storage is not configured on this deployment." },
      503
    );
  }
  return privateJson(
    { error: "db_error", message: "History storage is temporarily unavailable." },
    500
  );
}

const DATE_PARAM = /^\d{4}-\d{2}-\d{2}$/;

/** Strict YYYY-MM-DD calendar date; rejects rollovers like 2026-02-30. */
function parseDateParam(value: string, endOfDay: boolean): Date | null {
  if (!DATE_PARAM.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedJson();

  const { searchParams } = request.nextUrl;
  if (searchParams.get("analytics") === "1") {
    try { return privateJson(await getAssessmentAnalytics(user.id)); } catch (err) { return dbError(err); }
  }
  const filtering = ["q", "risk", "from", "to", "sort", "page"].some((key) => searchParams.has(key));
  if (filtering) {
    const page = Number(searchParams.get("page") ?? 1);
    const q = searchParams.get("q") ?? "";
    const risk = searchParams.get("risk") ?? "all";
    const sort = searchParams.get("sort") ?? "newest";
    const fromText = searchParams.get("from"); const toText = searchParams.get("to");
    const from = fromText ? (parseDateParam(fromText, false) ?? undefined) : undefined;
    const to = toText ? (parseDateParam(toText, true) ?? undefined) : undefined;
    if (!Number.isInteger(page) || page < 1 || page > 10000 || q.length > 80 || !["all","low","high"].includes(risk) || !["newest","oldest","highest","lowest"].includes(sort) || (fromText && !from) || (toText && !to) || (from && to && from > to)) return privateJson({ error:"invalid_query", message:"Invalid history filters." },400);
    try { return privateJson(await searchAssessments(user.id,{page,pageSize:10,q,risk,from,to,sort})); } catch(err) { return dbError(err); }
  }
  const requestedLimit = Number(searchParams.get("limit") ?? 20);
  const requestedOffset = Number(searchParams.get("offset") ?? 0);
  if (!Number.isInteger(requestedLimit) || !Number.isInteger(requestedOffset) || requestedOffset < 0) {
    return privateJson({ error: "invalid_pagination", message: "Invalid history pagination." }, 400);
  }

  try {
    const result = await listAssessments(user.id, {
      limit: requestedLimit,
      offset: requestedOffset,
    });
    return privateJson(result);
  } catch (err) {
    return dbError(err);
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedJson();
  if (!isSameOriginMutation(request)) {
    return privateJson({ error: "forbidden", message: "Cross-origin request rejected." }, 403);
  }

  try {
    const deleted = await deleteAllAssessments(user.id);
    return privateJson({ success: true, deleted });
  } catch (err) {
    return dbError(err);
  }
}
