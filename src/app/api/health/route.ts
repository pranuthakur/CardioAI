export async function GET() {
  return Response.json({
    status: "ok",
    service: "cardioai",
    timestamp: new Date().toISOString(),
  });
}
