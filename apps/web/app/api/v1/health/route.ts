import { healthV1 } from "@ridelink/api-client";
export function GET() {
  return Response.json(healthV1.parse({ status: "ok" }));
}
