import { defaultLimits, hasGpxExtension } from "@ridelink/gpx-core";
import type { Reply } from "./preview";

export function selectFile(
  file: File,
  finish: (result: Reply) => void,
  createWorker = () =>
    new Worker(new URL("./preview.worker.ts", import.meta.url)),
) {
  if (!hasGpxExtension(file.name)) {
    finish({ error: "Choose a file ending in .gpx." });
    return;
  }
  if (file.size > defaultLimits.bytes) {
    finish({
      error: `File too large. Choose a GPX file up to ${defaultLimits.bytes / 1048576} MiB.`,
    });
    return;
  }
  let worker: Worker;
  try {
    worker = createWorker();
  } catch {
    finish({
      error:
        "Local processing is unavailable. Try a browser with Web Worker support.",
    });
    return;
  }
  let active = true;
  function cancel() {
    active = false;
    clearTimeout(timer);
    worker.terminate();
  }
  function complete(result: Reply) {
    if (!active) return;
    cancel();
    finish(result);
  }
  const timer = setTimeout(
    () => complete({ error: "Preview timed out. Try a smaller file." }),
    15000,
  );
  function failed() {
    complete({
      error: "Local processing failed. Try again or choose a different file.",
    });
  }
  worker.onerror = (event) => {
    event.preventDefault();
    failed();
  };
  worker.onmessageerror = failed;
  worker.onmessage = ({ data }: MessageEvent<Reply>) => complete(data);
  try {
    worker.postMessage(file);
  } catch {
    failed();
  }
  return cancel;
}
