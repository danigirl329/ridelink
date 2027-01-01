import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Repository, Artifact, RecordPair } from "@ridelink/database";
import type { Storage, Kind } from "./files.ts";
import { day, expiration, type PublicRide } from "../app/upload/publication.ts";
import { isolate } from "./isolate.ts";
import { defaultLimits } from "@ridelink/gpx-core";
export class Rejected extends Error {}
const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
type Validation = { review: string[]; clean: string; original: string };
const owner = "local-operator";
export type Input = {
  name: string;
  description: string;
  expires: string;
  allowOriginal: boolean;
  confirm: true;
  acceptLoss: boolean;
  requestId: string;
};
export function validate(input: unknown, now: number): Input {
  if (!input || typeof input !== "object")
    throw new Rejected("Missing publication details.");
  const data = input as Partial<Input>;
  const {
    name,
    description,
    expires,
    allowOriginal,
    confirm,
    requestId,
    acceptLoss,
  } = data;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 100 ||
    typeof description !== "string" ||
    description.length > 1000 ||
    /[\p{Cs}\uFFFE\uFFFF]/u.test(name + description) ||
    [...(name + description)].some(
      (c) => c.charCodeAt(0) < 32 && c !== "\n" && c !== "\t" && c !== "\r",
    ) ||
    typeof expires !== "string" ||
    !expiration(expires, now) ||
    typeof allowOriginal !== "boolean" ||
    confirm !== true ||
    typeof acceptLoss !== "boolean" ||
    typeof requestId !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      requestId,
    )
  )
    throw new Rejected(
      "Check the name, description, confirmation and expiration within 90 days.",
    );
  return {
    name: name.trim(),
    description: description.trim(),
    expires,
    allowOriginal,
    confirm,
    requestId,
    acceptLoss,
  };
}
export function safeFilename(name: string, kind: Kind) {
  return (
    (name
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "Ride") +
    "-" +
    kind +
    ".gpx"
  );
}
export function sharing(
  repo: Repository,
  storage: Storage,
  processFile = isolate,
  clock = Date.now,
) {
  async function prepare(bytes: Uint8Array, name: string, acceptLoss: boolean) {
    if (!bytes.length || bytes.length > defaultLimits.bytes)
      throw new Rejected("Empty or oversized GPX.");
    const data = await processFile(bytes, name);
    if (!data.copy) throw new Rejected(data.error);
    if (data.validation.review.length && !acceptLoss)
      throw new Rejected(
        "Review and explicitly accept the sharing copy changes. " +
          data.validation.review.join(" "),
      );
    return data;
  }
  async function stage(
    rideId: string,
    bytes: Uint8Array,
    data: Awaited<ReturnType<typeof prepare>>,
    allowOriginal: boolean,
  ) {
    const { copy, ...metadata } = data;
    const artifact: Artifact = {
      ...metadata,
      validation: {
        ...data.validation,
        original: digest(bytes),
        clean: digest(copy),
      },
      allowOriginal,
      rideId,
      objectId: randomUUID(),
    };
    await storage.put(artifact.objectId, "original", bytes);
    await storage.put(artifact.objectId, "clean", copy);
    return artifact;
  }
  // Only remove generated keys unreachable from committed rows. Serialize with staging.
  async function sweep() {
    return repo.locked(async (tx) => {
      const keep = await tx.activeKeys();
      let failed = 0;
      for (const key of await storage.list()) {
        if (keep.has(key.id)) continue;
        try {
          await storage.remove(key.id, key.kind);
        } catch {
          failed++;
        }
      }
      return failed;
    });
  }
  async function cleanupStatus() {
    try {
      return (await sweep()) === 0;
    } catch {
      return false;
    }
  }
  async function change<T>(run: () => Promise<T>) {
    try {
      return await run();
    } catch (error) {
      // A lost commit acknowledgement must never cause deletion of live files.
      await cleanupStatus();
      throw error;
    }
  }
  function owned(pair: RecordPair | undefined) {
    if (!pair || pair.ride.ownerKey !== owner)
      throw new Rejected("Unknown local ride.");
    return pair;
  }
  async function publish(input: unknown, bytes: Uint8Array) {
    const options = validate(input, clock());
    const { name, description, allowOriginal, requestId } = options;
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(options))
      .update(bytes)
      .digest("hex");
    const data = await prepare(bytes, name, options.acceptLoss);
    return change(() =>
      repo.locked(async (tx) => {
        const previous = await tx.find("requestId", requestId);
        if (previous) {
          if (previous.ride.fingerprint !== fingerprint)
            throw new Rejected("Request already used. Review and retry.");
          return previous.ride.shareId;
        }
        const now = new Date(clock()),
          expiresAt = expiration(options.expires, now.getTime());
        if (!expiresAt) throw new Rejected("Choose a future expiration date.");
        const ride = {
          id: randomUUID(),
          shareId: randomBytes(24).toString("hex"),
          ownerKey: owner,
          requestId,
          fingerprint,
          name,
          description,
          createdAt: now,
          publishedAt: now,
          expiresAt,
        };
        const artifact = await stage(ride.id, bytes, data, allowOriginal);
        if (expiresAt.getTime() <= clock())
          throw new Rejected(
            "Ride expired before publication. Choose a later date.",
          );
        await tx.insert({ ride, artifact });
        return ride.shareId;
      }),
    );
  }
  async function replace(
    shareId: string,
    bytes: Uint8Array,
    acceptLoss: boolean,
  ) {
    const original = await repo.locked(async (tx) =>
      owned(await tx.find("shareId", shareId)),
    );
    const data = await prepare(bytes, original.ride.name, acceptLoss);
    await change(() =>
      repo.locked(async (tx) => {
        const { ride, artifact } = owned(await tx.find("shareId", shareId));
        if (
          artifact.objectId !== original.artifact.objectId ||
          ride.expiresAt.getTime() <= clock()
        )
          throw new Rejected("Ride changed or expired.");
        const next = await stage(ride.id, bytes, data, false);
        if (ride.expiresAt.getTime() <= clock())
          throw new Rejected("Ride expired.");
        await tx.swap(next);
      }),
    );
    return cleanupStatus();
  }
  async function remove(shareId: string) {
    await repo.locked(async (tx) => {
      const { ride } = owned(await tx.find("shareId", shareId));
      await tx.remove(ride.id);
    });
    return cleanupStatus();
  }
  async function cleanup() {
    const purged = await repo.locked((tx) =>
      tx.purge(new Date(clock() - 30 * day)),
    );
    return { purged, complete: await cleanupStatus() };
  }
  async function read(shareId: string, kind?: Kind) {
    return repo.locked(async (tx) => {
      const pair = await tx.find("shareId", shareId);
      if (!pair || pair.ride.expiresAt.getTime() <= clock()) return null;
      const { ride, artifact } = pair;
      // Older copies may have dropped the entire path. Require replacement.
      if (
        (artifact.preview as PublicRide["preview"]).warnings.some(
          ([code]) => code === "EXTENSION_OMITTED",
        )
      )
        return null;
      const validation = artifact.validation as Validation;
      if (kind) {
        if (kind === "original" && !artifact.allowOriginal) return null;
        const bytes = await storage.get(artifact.objectId, kind);
        if (digest(bytes) !== validation[kind])
          throw Error("Artifact integrity failure");
        if (ride.expiresAt.getTime() <= clock()) return null;
        return {
          bytes,
          filename: safeFilename(ride.name, kind),
          finished: () => repo.record(ride.id, kind),
        };
      }
      const { name, description, expiresAt } = ride;
      const details: PublicRide = {
        name,
        description,
        expiresAt: expiresAt.toISOString(),
        allowOriginal: artifact.allowOriginal,
        preview: artifact.preview as PublicRide["preview"],
        review: validation.review,
      };
      return { details };
    });
  }
  return {
    publish,
    read,
    replace,
    remove,
    cleanup,
    expired: () => repo.locked((tx) => tx.expired(new Date(clock()))),
  };
}
