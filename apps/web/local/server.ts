import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import next from "next";
import { connect, start } from "./runtime.ts";
import { api, localPeer, origin } from "./http.ts";

async function main() {
  const db = connect();
  const handle = api(await start(db));
  const app = next({
    dir: fileURLToPath(new URL("../", import.meta.url)),
    dev: false,
    hostname: "127.0.0.1",
    port: 3100,
  });
  await app.prepare();
  const render = app.getRequestHandler();
  const server = createServer(
    { requestTimeout: 30000, headersTimeout: 10000 },
    (req, res) => {
      if (!localPeer(req.socket.remoteAddress, req.headers)) {
        res.writeHead(403);
        res.end();
        return;
      }
      res.setHeader(
        "Referrer-Policy",
        req.url?.startsWith("/r/") ? "no-referrer" : "same-origin",
      );
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
      const url = req.url ?? "";
      if (
        url.startsWith("/api/v1/rides") ||
        url.startsWith("/api/v1/sharing")
      ) {
        void handle(req, res);
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405);
        res.end();
        return;
      }
      void render(req, res).catch(() => res.destroy());
    },
  );
  server.maxConnections = 32;
  server.setTimeout(30000, (s) => s.destroy());
  server.on("error", () => {
    console.error("Cannot start loopback listener.");
    process.exit(1);
  });
  server.listen(3100, "127.0.0.1", () =>
    console.log("Local RideLink prototype at " + origin),
  );
}
main().catch(() => {
  console.error(
    "Local sharing unavailable. Check opt-in, database migration and web build.",
  );
  process.exit(1);
});
