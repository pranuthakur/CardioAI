const PRIVATE_NO_STORE = {
  "Cache-Control": "private, no-store, max-age=0, must-revalidate",
  Pragma: "no-cache",
};

export function privateJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: PRIVATE_NO_STORE });
}

export function unauthorizedJson(): Response {
  return privateJson(
    { error: "unauthorized", message: "A valid CardioAI account session is required." },
    401
  );
}
