import { NextRequest } from "next/server";
import { z } from "zod";
import { isSameOriginMutation } from "@/lib/security/csrf";
import { getCurrentUser } from "@/lib/auth/server";
import {
  DbUnavailableError,
  deleteAssessment,
  getAssessment,
} from "@/lib/db/queries";
import { privateJson, unauthorizedJson } from "@/lib/http/responses";

const idSchema = z.string().uuid();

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

type RouteCtx = { params: Promise<{ id: string }> };

async function resolveId(ctx: RouteCtx) {
  const { id } = await ctx.params;
  const parsed = idSchema.safeParse(id);
  return parsed.success ? parsed.data : null;
}

export async function GET(_request: NextRequest, ctx: RouteCtx) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedJson();

  try {
    const id = await resolveId(ctx);
    if (!id) return privateJson({ error: "invalid_id", message: "Invalid assessment id." }, 400);

    const item = await getAssessment(user.id, id);
    if (!item) return privateJson({ error: "not_found", message: "Assessment not found." }, 404);
    return privateJson({ item });
  } catch (err) {
    return dbError(err);
  }
}

export async function DELETE(request: NextRequest, ctx: RouteCtx) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedJson();
  if (!isSameOriginMutation(request)) {
    return privateJson({ error: "forbidden", message: "Cross-origin request rejected." }, 403);
  }

  try {
    const id = await resolveId(ctx);
    if (!id) return privateJson({ error: "invalid_id", message: "Invalid assessment id." }, 400);

    const deleted = await deleteAssessment(user.id, id);
    if (!deleted) return privateJson({ error: "not_found", message: "Assessment not found." }, 404);
    return privateJson({ success: true });
  } catch (err) {
    return dbError(err);
  }
}
