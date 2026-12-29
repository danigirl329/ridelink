import { it, expect } from "vitest";
import { checkHealth } from "./index";
it("rejects invalid responses and HTTP failures", async () => {
  for (const response of [
    Response.json({ status: "unknown" }),
    new Response(null, { status: 503 }),
  ]) {
    await expect(
      checkHealth("https://example.org", async () => response),
    ).rejects.toThrow();
  }
});
