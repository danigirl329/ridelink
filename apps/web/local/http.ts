import type { IncomingMessage, ServerResponse } from "node:http";
import { defaultLimits } from "@ridelink/gpx-core";
import { Rejected, type sharing } from "./service.ts";
import { maxHeader } from "../app/upload/publication.ts";

export const origin = "http://127.0.0.1:3100";
type Headers = IncomingMessage["headers"];
export function localPeer(peer: string | undefined, headers: Headers) {
  return (
    peer === "127.0.0.1" &&
    headers.host === "127.0.0.1:3100" &&
    !Object.keys(headers).some(
      (k) =>
        k === "forwarded" || k.startsWith("x-forwarded-") || k === "x-real-ip",
    )
  );
}
export function allowedPost(headers: Headers) {
  return (
    headers.origin === origin &&
    headers["x-ridelink-publish"] === "1" &&
    headers["content-type"] === "application/octet-stream" &&
    !headers["content-encoding"] &&
    (!headers["sec-fetch-site"] || headers["sec-fetch-site"] === "same-origin")
  );
}
export function prefetch(headers: Headers) {
  return (
    /prefetch|prerender/i.test(
      [headers.purpose, headers["sec-purpose"], headers["x-moz"]].join(" "),
    ) || headers["next-router-prefetch"] !== undefined
  );
}
class TooLarge extends Error {}
export async function receive(
  stream: AsyncIterable<Uint8Array>,
  declared?: string,
) {
  const maximum = 4 + maxHeader + defaultLimits.bytes;
  if (declared && Number(declared) > maximum) throw new TooLarge();
  const buffer = Buffer.alloc(maximum);
  let length = 0,
    header: number | undefined;
  for await (const chunk of stream) {
    length += chunk.length;
    if (length > maximum) throw new TooLarge();
    buffer.set(chunk, length - chunk.length);
    if (header === undefined && length >= 4) {
      header = buffer.readUInt32BE();
      if (header > maxHeader) throw new TooLarge();
    }
    if (header !== undefined && length > header + 4 + defaultLimits.bytes)
      throw new TooLarge();
  }
  if (!header || length < 4 + header)
    throw new Rejected("Missing request header.");
  const body = buffer.subarray(0, length);
  let input: unknown;
  try {
    input = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        body.subarray(4, 4 + header),
      ),
    );
  } catch {
    throw new Rejected("Invalid request header.");
  }
  return { input, bytes: body.subarray(4 + header) };
}

export function api(service: ReturnType<typeof sharing>) {
  let publishing = false;
  return async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    function send(status: number, data: unknown) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    }
    const url = req.url ?? "",
      h = req.headers;
    try {
      if (
        (h.origin && h.origin !== origin) ||
        (h["sec-fetch-site"] &&
          h["sec-fetch-site"] !== "same-origin" &&
          h["sec-fetch-site"] !== "none")
      )
        return send(403, {});
      if (url === "/api/v1/sharing" && req.method === "GET")
        return send(200, { enabled: true });
      if (url === "/api/v1/rides" && req.method === "POST") {
        if (!allowedPost(h)) return send(403, {});
        if (publishing)
          return send(429, {
            error: "Another ride is processing. Retry shortly.",
          });
        publishing = true;
        try {
          const { input, bytes } = await receive(
            req.iterator({ destroyOnReturn: false }),
            h["content-length"],
          );
          const shareId = await service.publish(input, bytes);
          return send(201, { url: origin + "/r/" + shareId });
        } finally {
          publishing = false;
        }
      }
      const match =
        /^\/api\/v1\/rides\/([a-f0-9]{48})(?:\/(clean|original))?$/.exec(url);
      if (!match?.[1] || !(req.method === "GET" || req.method === "HEAD"))
        return send(404, {});
      if (prefetch(h)) {
        res.writeHead(204);
        res.end();
        return;
      }
      const kind =
        match[2] === "original"
          ? "original"
          : match[2] === "clean"
            ? "clean"
            : undefined;
      const record = await service.read(match[1], kind);
      if (!record) return send(404, { error: "Ride or file unavailable." });
      if (record.details) return send(200, record.details);
      res.writeHead(200, {
        "Content-Type": "application/gpx+xml",
        "Content-Disposition": 'attachment; filename="' + record.filename + '"',
        "Content-Length": record.bytes.length,
        "Content-Security-Policy": "sandbox; default-src 'none'",
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      res.once("finish", () => {
        void record
          .finished()
          .catch(() => console.warn("Download event unavailable"));
      });
      res.end(record.bytes);
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (!req.complete) res.setHeader("Connection", "close");
      if (error instanceof TooLarge)
        return send(413, { error: "File or publication details too large." });
      if (error instanceof Rejected) return send(422, { error: error.message });
      send(503, {
        error: "Local processing or storage unavailable. Retry shortly.",
      });
    }
  };
}
