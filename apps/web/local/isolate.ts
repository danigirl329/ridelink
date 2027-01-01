import { fork } from "node:child_process";
import type { Processed } from "./processor.ts";
let busy = false;
export async function isolate(
  bytes: Uint8Array,
  name: string,
): Promise<Processed> {
  if (busy) throw Error("Processor busy");
  busy = true;
  try {
    return await new Promise<Processed>((resolve, reject) => {
      const child = fork(new URL("./child.ts", import.meta.url), [], {
        serialization: "advanced",
        env: { NODE_ENV: "development" },
        stdio: ["ignore", "ignore", "ignore", "ipc"],
        execArgv: ["--max-old-space-size=256"],
      });
      const timeout = setTimeout(() => child.kill("SIGKILL"), 10000);
      let result: Processed | undefined;
      child.on("message", (message: Processed) => {
        result = message;
      });
      child.once("error", () => child.kill("SIGKILL"));
      child.once("close", (code) => {
        clearTimeout(timeout);
        if (code === 0 && result) resolve(result);
        else reject(Error("Isolated processing failed"));
      });
      child.send({ bytes, name });
    });
  } finally {
    busy = false;
  }
}
