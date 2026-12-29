import { z } from "zod";
export const healthV1 = z.object({ status: z.literal("ok") });
export async function checkHealth(
  origin: string,
  request: typeof fetch = fetch,
) {
  const response = await request(new URL("/api/v1/health", origin));
  if (!response.ok) throw new Error("Health check failed");
  return healthV1.parse(await response.json());
}
