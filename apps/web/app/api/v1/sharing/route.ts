// Only the explicit loopback launcher overrides this capability.
export function GET() {
  return Response.json(
    { enabled: false },
    { headers: { "Cache-Control": "no-store" } },
  );
}
