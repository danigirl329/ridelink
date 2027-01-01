import { processRoute } from "./processor.ts";
process.once(
  "message",
  ({ bytes, name }: { bytes: Uint8Array; name: string }) => {
    process.send?.(processRoute(bytes, name), () => process.disconnect());
  },
);
