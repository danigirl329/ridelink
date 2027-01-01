import { preparePreview } from "./preview";

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  let data: ArrayBuffer;
  try {
    data = await file.arrayBuffer();
  } catch {
    self.postMessage({
      error: "Unable to read this file. Check access and select it again.",
    });
    return;
  }
  self.postMessage(preparePreview(new Uint8Array(data)));
};
