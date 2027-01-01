import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  jsonb,
  bigint,
} from "drizzle-orm/pg-core";
import { eq, sql, lte } from "drizzle-orm";
import { readFile } from "node:fs/promises";
import { openDatabase } from "./connection.ts";

const instant = (name: string) => timestamp(name, { withTimezone: true });
export const rides = pgTable("rl_rides", {
  id: uuid().primaryKey(),
  shareId: text("share_id").notNull().unique(),
  requestId: uuid("request_id").notNull().unique(),
  fingerprint: text().notNull(),
  ownerKey: text("owner_key").notNull(),
  name: text().notNull(),
  description: text().notNull(),
  createdAt: instant("created_at").notNull(),
  publishedAt: instant("published_at").notNull(),
  expiresAt: instant("expires_at").notNull(),
});
export const artifacts = pgTable("rl_artifacts", {
  rideId: uuid("ride_id")
    .primaryKey()
    .references(() => rides.id, { onDelete: "cascade" }),
  objectId: uuid("object_id").notNull().unique(),
  allowOriginal: boolean("allow_original").notNull(),
  sourceApp: text("source_app").notNull(),
  creator: text(),
  preview: jsonb().notNull(),
  validation: jsonb().notNull(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
});
export const downloads = pgTable("rl_downloads", {
  id: bigint({ mode: "bigint" }).primaryKey().generatedAlwaysAsIdentity(),
  rideId: uuid("ride_id")
    .notNull()
    .references(() => rides.id, { onDelete: "cascade" }),
  kind: text().notNull(),
  finishedAt: instant("finished_at").notNull().defaultNow(),
});
export type Ride = typeof rides.$inferSelect;
export type Artifact = typeof artifacts.$inferInsert;
export type RecordPair = { ride: Ride; artifact: Artifact };
export interface Operations {
  find(
    key: "shareId" | "requestId",
    value: string,
  ): Promise<RecordPair | undefined>;
  insert(pair: RecordPair): Promise<void>;
  swap(artifact: Artifact): Promise<void>;
  remove(id: string): Promise<void>;
  purge(cutoff: Date): Promise<number>;
  activeKeys(): Promise<Set<string>>;
  expired(now: Date): Promise<{ shareId: string; expiresAt: Date }[]>;
}
export interface Repository {
  locked<T>(use: (tx: Operations) => Promise<T>): Promise<T>;
  record(id: string, kind: "original" | "clean"): Promise<void>;
}

export function localDatabase(url: string) {
  const parsed = new URL(url);
  if (
    !["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname) ||
    parsed.search ||
    !/^\/ridelink_(dev|test)$/.test(parsed.pathname)
  )
    throw Error("Use a dedicated local RideLink database");
  const { db, close } = openDatabase(url);
  const repository: Repository = {
    async locked(use) {
      return db.transaction(async (tx) => {
        // Serializes filesystem writes and orphan sweeps across CLI/server processes.
        await tx.execute(sql`select pg_advisory_xact_lock(74002401)`);
        return use({
          async find(key, value) {
            const [row] = await tx
              .select({ ride: rides, artifact: artifacts })
              .from(rides)
              .innerJoin(artifacts, eq(artifacts.rideId, rides.id))
              .where(eq(rides[key], value));
            return row;
          },
          async insert({ ride, artifact }) {
            await tx.insert(rides).values(ride);
            await tx.insert(artifacts).values(artifact);
          },
          async swap(artifact) {
            await tx
              .update(artifacts)
              .set({ ...artifact, updatedAt: new Date() })
              .where(eq(artifacts.rideId, artifact.rideId));
          },
          async remove(id) {
            await tx.delete(rides).where(eq(rides.id, id));
          },
          async purge(cutoff) {
            return (
              await tx
                .delete(rides)
                .where(lte(rides.expiresAt, cutoff))
                .returning({ id: rides.id })
            ).length;
          },
          async activeKeys() {
            return new Set(
              (await tx.select({ id: artifacts.objectId }).from(artifacts)).map(
                (row) => row.id,
              ),
            );
          },
          async expired(now) {
            return tx
              .select({ shareId: rides.shareId, expiresAt: rides.expiresAt })
              .from(rides)
              .where(lte(rides.expiresAt, now));
          },
        });
      });
    },
    async record(rideId, kind) {
      await db.insert(downloads).values({ rideId, kind });
    },
  };
  return {
    db,
    close,
    repository,
    async migrate() {
      const migration = await readFile(
        new URL("../migrations/001-sharing.sql", import.meta.url),
        "utf8",
      );
      await db.transaction(async (tx) => {
        for (const statement of migration.split(";"))
          if (statement.trim()) await tx.execute(sql.raw(statement));
      });
    },
    async namespace() {
      const [row] = await db.execute<{ namespace: string }>(
        sql`select namespace from rl_installation where singleton`,
      );
      if (!row) throw Error("Migration required");
      return row.namespace;
    },
  };
}
