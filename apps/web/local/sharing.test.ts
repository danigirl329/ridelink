import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { afterEach, expect, it, vi } from "vitest";
import {
  type RecordPair,
  type Operations,
  type Repository,
  localDatabase,
  downloads,
} from "@ridelink/database";
import { defaultLimits } from "@ridelink/gpx-core";
import { allowedPost, origin, receive, localPeer, api } from "./http.ts";
import { enabled } from "./runtime.ts";
import { localFiles } from "./files.ts";
import { processRoute } from "./processor.ts";
import { isolate } from "./isolate.ts";
import { sharing, safeFilename, validate } from "./service.ts";
import { dateAfter, day, expiration } from "../app/upload/publication.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`../../../fixtures/gpx/${name}.gpx`, import.meta.url));
const now = Date.UTC(2026, 0, 1);
function options() {
  return {
    name: "Test & ride",
    description: "Optional",
    expires: dateAfter(30, now),
    allowOriginal: false,
    acceptLoss: true,
    confirm: true,
    requestId: randomUUID(),
  };
}
const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0))
    await rm(root, { recursive: true, force: true });
});
async function setup() {
  const dir = await mkdtemp(join(tmpdir(), "rl-test-"));
  roots.push(dir);
  const namespace = randomUUID();
  const storage = await localFiles(dir, namespace);
  const records = new Map<string, RecordPair>();
  const ops: Operations = {
    async find(key, value) {
      return [...records.values()].find((p) => p.ride[key] === value);
    },
    async insert(row) {
      records.set(row.ride.id, row);
    },
    async swap(a) {
      const row = records.get(a.rideId);
      if (row) row.artifact = a;
    },
    async activeKeys() {
      return new Set([...records.values()].map((r) => r.artifact.objectId));
    },
    async remove(id) {
      records.delete(id);
    },
    async expired(t) {
      return [...records.values()]
        .map((r) => r.ride)
        .filter((r) => r.expiresAt <= t);
    },
    async purge(t) {
      const expired = await ops.expired(t);
      for (const row of expired) {
        const pair = await ops.find("shareId", row.shareId);
        if (pair) records.delete(pair.ride.id);
      }
      return expired.length;
    },
  };
  const repo: Repository = {
    locked: (fn) => fn(ops),
    record: vi.fn(async () => {}),
  };
  let time = now;
  const service = sharing(
    repo,
    storage,
    async (bytes, name) => processRoute(bytes, name),
    () => time,
  );
  return {
    dir,
    namespace,
    storage,
    service,
    ops,
    repo,
    setTime: (t: number) => {
      time = t;
    },
  };
}
it("rejects disabled, remote and cross-origin publication", () => {
  expect(enabled({ NODE_ENV: "development" })).toBe(false);
  expect(enabled({ NODE_ENV: "production", RIDELINK_LOCAL: "1" })).toBe(false);
  expect(enabled({ NODE_ENV: "development", RIDELINK_LOCAL: "1" })).toBe(true);
  expect(() =>
    localDatabase("postgres://example.invalid/ridelink_test"),
  ).toThrow();
  const headers = {
    host: "127.0.0.1:3100",
    origin,
    "x-ridelink-publish": "1",
    "content-type": "application/octet-stream",
  };
  expect(localPeer("127.0.0.1", headers)).toBe(true);
  expect(localPeer("192.0.2.1", headers)).toBe(false);
  expect(localPeer("127.0.0.1", { ...headers, host: "example.invalid" })).toBe(
    false,
  );
  expect(localPeer("127.0.0.1", { ...headers, forwarded: "for=test" })).toBe(
    false,
  );
  expect(allowedPost(headers)).toBe(true);
  for (const overrides of [
    { origin: "null" },
    { origin: "https://example.invalid" },
    { "x-ridelink-publish": undefined },
    { "sec-fetch-site": "cross-site" },
    { "content-type": "text/plain" },
  ])
    expect(allowedPost({ ...headers, ...overrides })).toBe(false);
});
it("enforces the date, metadata and consent boundaries", () => {
  expect(expiration(dateAfter(90, now), now)?.getTime()).toBe(now + 90 * day);
  for (const expires of [
    dateAfter(91, now),
    dateAfter(0, now),
    "2026-02-30",
    "invalid",
  ])
    expect(expiration(expires, now)).toBeNull();
  for (const change of [
    { name: " " },
    { description: "a".repeat(1001) },
    { confirm: false },
    { allowOriginal: "yes" },
    { requestId: "1" },
  ])
    expect(() => validate({ ...options(), ...change }, now)).toThrow();
  expect(safeFilename("../../Test\r\n: Ride", "clean")).toBe(
    "Test-Ride-clean.gpx",
  );
});
it("stops an over-limit stream without consuming its tail", async () => {
  let tail = false;
  async function* body() {
    yield Buffer.from([0, 0]);
    yield Buffer.from([0, 2, 123, 125]);
    yield Buffer.alloc(defaultLimits.bytes + 1);
    tail = true;
  }
  await expect(receive(body())).rejects.toThrow();
  expect(tail).toBe(false);
  await expect(receive(body(), "99999999")).rejects.toThrow();
});
it("uses exclusive generated files, refuses traversal and symlinks", async () => {
  const { storage, dir, namespace } = await setup();
  const id = randomUUID();
  await expect(
    storage.put("../other", "clean", fixture("mixed")),
  ).rejects.toThrow();
  await storage.put(id, "original", fixture("mixed"));
  await expect(storage.put(id, "original", fixture("track"))).rejects.toThrow();
  await writeFile(join(dir, "other"), "secret");
  await symlink(join(dir, "other"), join(dir, namespace, id + ".rl-clean"));
  await expect(storage.get(id, "clean")).rejects.toThrow();
  expect(await storage.get(id, "original")).toEqual(fixture("mixed"));
});
it("publishes once, redacts private fields and checks download permission", async () => {
  const { service, storage, ops } = await setup();
  const input = options(),
    bytes = fixture("mixed");
  const id = await service.publish(input, bytes);
  expect(id).toMatch(/^[0-9a-f]{48}$/);
  expect(await service.publish(input, bytes)).toBe(id);
  await expect(
    service.publish({ ...input, name: "Changed" }, bytes),
  ).rejects.toThrow();
  const row = await ops.find("shareId", id);
  expect(row?.ride.id).not.toBe(id);
  expect(await storage.list()).toHaveLength(2);
  expect(await service.read(id, "original")).toBeNull();
  const view = await service.read(id);
  expect(view?.details?.name).toBe(input.name);
  expect(JSON.stringify(view)).not.toMatch(
    /Synthetic|Example|objectId|ownerKey|fingerprint|requestId/,
  );
  const file = await service.read(id, "clean");
  expect(file?.filename).toBe("Test-ride-clean.gpx");
  expect(file?.bytes?.toString()).not.toContain("Example");
  expect(await storage.get(row!.artifact.objectId, "original")).toEqual(bytes);
});
it("revalidates inside a child and requires explicit acceptance of uncertain losses", async () => {
  const { service, storage } = await setup();
  const extension = Buffer.from(
    fixture("mixed")
      .toString()
      .replace(
        "</gpx>",
        '<extensions><v:x xmlns:v="urn:vendor"/></extensions></gpx>',
      ),
  );
  await expect(
    service.publish({ ...options(), acceptLoss: false }, extension),
  ).rejects.toThrow(/review/i);
  await expect(service.publish(options(), extension)).rejects.toThrow(
    /blocked/i,
  );
  for (const name of ["malformed", "invalid", "minimal11", "doctype"])
    await expect(service.publish(options(), fixture(name))).rejects.toThrow();
  expect(await storage.list()).toHaveLength(0);
  const output = await isolate(fixture("mixed"), "Ride");
  expect(output.preview?.counts.points).toBe(6);
  expect((await isolate(fixture("doctype"), "Ride")).error).toMatch(
    /prohibited/i,
  );
});
it("rolls back failed publication and replacement with compensating cleanup", async () => {
  const { ops, service, storage } = await setup();
  vi.spyOn(ops, "insert").mockRejectedValueOnce(Error("db"));
  await expect(service.publish(options(), fixture("mixed"))).rejects.toThrow();
  expect(await storage.list()).toHaveLength(0);
  const id = await service.publish(
    { ...options(), allowOriginal: true },
    fixture("mixed"),
  );
  vi.spyOn(ops, "swap").mockRejectedValueOnce(Error("db"));
  await expect(service.replace(id, fixture("track"), true)).rejects.toThrow();
  const put = storage.put;
  vi.spyOn(storage, "put")
    .mockImplementationOnce(put)
    .mockRejectedValueOnce(Error("disk"));
  await expect(service.replace(id, fixture("track"), true)).rejects.toThrow();
  expect((await service.read(id, "original"))?.bytes).toEqual(fixture("mixed"));
  expect(await storage.list()).toHaveLength(2);
});
it("keeps the link and expiration across replacement, resets consent and retries cleanup", async () => {
  const { service, storage } = await setup();
  const id = await service.publish(
    { ...options(), allowOriginal: true },
    fixture("mixed"),
  );
  vi.spyOn(storage, "remove").mockRejectedValueOnce(Error("disk"));
  expect(await service.replace(id, fixture("disconnected"), false)).toBe(false);
  expect((await service.read(id))?.details).toMatchObject({
    expiresAt: new Date(now + 30 * day).toISOString(),
    preview: { counts: { tracks: 2 } },
    allowOriginal: false,
  });
  expect(await service.read(id, "original")).toBeNull();
  expect(await storage.list()).toHaveLength(3);
  expect(await service.cleanup()).toEqual({ complete: true, purged: 0 });
  expect(await storage.list()).toHaveLength(2);
});
it("denies at expiry, retains until day 30 and purges idempotently", async () => {
  const { service, setTime, storage } = await setup();
  const id = await service.publish(options(), fixture("track"));
  setTime(now + 30 * day - 1);
  expect(await service.read(id)).toBeTruthy();
  setTime(now + 30 * day);
  expect(await service.read(id)).toBeNull();
  expect(await service.read(id, "clean")).toBeNull();
  await expect(service.replace(id, fixture("mixed"), true)).rejects.toThrow();
  expect(await service.expired()).toHaveLength(1);
  setTime(now + 60 * day - 1);
  expect((await service.cleanup()).purged).toBe(0);
  expect(await storage.list()).toHaveLength(2);
  setTime(now + 60 * day);
  expect((await service.cleanup()).purged).toBe(1);
  expect(await storage.list()).toHaveLength(0);
  expect((await service.cleanup()).purged).toBe(0);
});
it("fails closed on corrupt artifacts and inaccessible storage during revocation", async () => {
  const { storage, service } = await setup();
  const id = await service.publish(options(), fixture("track"));
  vi.spyOn(storage, "get").mockResolvedValueOnce(fixture("mixed"));
  await expect(service.read(id, "clean")).rejects.toThrow(/integrity/);
  vi.spyOn(storage, "list").mockRejectedValueOnce(Error("offline"));
  expect(await service.remove(id)).toBe(false);
  expect(await service.read(id)).toBeNull();
  expect((await service.cleanup()).complete).toBe(true);
});
it("revokes before unlink and never deletes another ride's files", async () => {
  const { storage, service } = await setup();
  const id = await service.publish(options(), fixture("track"));
  const other = await service.publish(options(), fixture("mixed"));
  vi.spyOn(storage, "remove").mockRejectedValueOnce(Error("disk"));
  expect(await service.remove(id)).toBe(false);
  expect(await service.read(id)).toBeNull();
  expect(await service.read(id, "clean")).toBeNull();
  expect((await service.cleanup()).complete).toBe(true);
  expect(await storage.list()).toHaveLength(2);
  expect((await service.read(other, "clean"))?.bytes).toBeDefined();
});
it("authorizes HTTP publication and only records completed GET responses", async () => {
  const { service, repo, storage } = await setup();
  const handle = api(service);
  const header = Buffer.from(JSON.stringify(options())),
    prefix = Buffer.alloc(4);
  prefix.writeUInt32BE(header.length);
  async function request(
    url: string,
    method: string,
    headers: Record<string, string> = {},
    body: Buffer[] = [],
  ) {
    const req = Object.assign(Readable.from(body), {
      headers,
      method,
      url,
      complete: true,
    }) as unknown as IncomingMessage;
    const res = Object.assign(new EventEmitter(), {
      writeHead: vi.fn(),
      setHeader: vi.fn(),
      end: vi.fn(),
    });
    await handle(req, res as unknown as ServerResponse);
    return res;
  }
  const post = await request(
    "/api/v1/rides",
    "POST",
    {
      origin,
      "content-type": "application/octet-stream",
      "x-ridelink-publish": "1",
    },
    [prefix, header, fixture("track")],
  );
  expect(post.writeHead.mock.calls[0]?.[0]).toBe(201);
  const id = JSON.parse(post.end.mock.calls[0]?.[0]).url.split("/").pop();
  const route = "/api/v1/rides/" + id;
  for (const res of [
    await request(route, "GET"),
    await request(route + "/original", "GET"),
    await request(route + "/clean", "HEAD"),
    await request(route + "/clean", "GET", { "sec-purpose": "prefetch" }),
  ])
    res.emit("finish");
  const download = await request(route + "/clean", "GET");
  expect(download.setHeader).toHaveBeenCalledWith(
    "Cache-Control",
    "private, no-store",
  );
  expect(repo.record).not.toHaveBeenCalled();
  download.emit("finish");
  expect(repo.record).toHaveBeenCalledTimes(1);
  vi.spyOn(storage, "get").mockRejectedValueOnce(Error("offline"));
  const failed = await request(route + "/clean", "GET");
  failed.emit("finish");
  expect(failed.writeHead.mock.calls[0]?.[0]).toBe(503);
  expect(repo.record).toHaveBeenCalledTimes(1);
});
it.skipIf(!process.env.RIDELINK_TEST_URL)(
  "migrates and exercises the isolated PostgreSQL repository",
  async () => {
    const url = process.env.RIDELINK_TEST_URL!;
    if (new URL(url).pathname !== "/ridelink_test")
      throw Error("Test database required");
    const db = localDatabase(url);
    const { storage } = await setup();
    const service = sharing(db.repository, storage, isolate, () => now);
    try {
      await db.migrate();
      await db.migrate();
      expect(await db.namespace()).toBeTruthy();
      const id = await service.publish(options(), fixture("mixed"));
      const before = (await db.db.select().from(downloads)).length;
      const response = await service.read(id, "clean");
      await response?.finished?.();
      expect(await db.db.select().from(downloads)).toHaveLength(before + 1);
      expect(await service.replace(id, fixture("track"), true)).toBe(true);
      expect((await service.read(id))?.details?.preview.counts.points).toBe(2);
      await service.remove(id);
      expect(await service.read(id)).toBeNull();
      expect(await db.db.select().from(downloads)).toHaveLength(before);
    } finally {
      await db.close();
    }
  },
);

it("refuses management by a different owner", async () => {
  const { ops, service } = await setup();
  const id = await service.publish(options(), fixture("track"));
  const row = await ops.find("shareId", id);
  if (!row) throw Error();
  row.ride.ownerKey = "someone-else";
  await expect(service.remove(id)).rejects.toThrow("Unknown local ride");
  await expect(service.replace(id, fixture("track"), true)).rejects.toThrow(
    "Unknown local ride",
  );
  expect((await service.read(id))?.details?.name).toBe("Test & ride");
});

it("keeps source provenance private and updates it after replacement", async () => {
  const { ops, service } = await setup();
  const creator = "calimoto gpx export (https://calimoto.com)";
  const bytes = Buffer.from(
    fixture("track").toString().replace("Synthetic", creator),
  );
  const id = await service.publish(options(), bytes);
  expect((await ops.find("shareId", id))?.artifact).toMatchObject({
    creator,
    sourceApp: "Calimoto",
  });
  expect(JSON.stringify(await service.read(id))).not.toMatch(/calimoto/i);
  await service.replace(id, fixture("mixed"), true);
  expect((await ops.find("shareId", id))?.artifact).toMatchObject({
    creator: "Synthetic",
    sourceApp: "unknown",
  });
});
it("delivers verified detail and quarantines earlier previews with omitted extensions", async () => {
  const { service, ops, storage } = await setup();
  const bytes = fixture("rever-turn");
  const id = await service.publish(options(), bytes);
  const row = await ops.find("shareId", id);
  if (!row) throw Error();
  expect(row.artifact.sourceApp).toBe("REVER");
  expect(await storage.get(row.artifact.objectId, "original")).toEqual(bytes);
  expect((await service.read(id))?.details?.preview.counts.embeddedPoints).toBe(
    4,
  );
  expect((await service.read(id, "clean"))?.bytes?.toString()).toContain(
    "<g:rpt",
  );
  Object.assign(row.artifact.preview as object, {
    warnings: [["EXTENSION_OMITTED", 1]],
  });
  expect(await service.read(id)).toBeNull();
  expect(await service.read(id, "clean")).toBeNull();
});
