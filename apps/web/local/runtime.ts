import { fileURLToPath } from "node:url";
import { localDatabase } from "@ridelink/database";
import { localFiles, type Storage } from "./files.ts";
import { sharing } from "./service.ts";

export function enabled(env: NodeJS.ProcessEnv) {
  return (
    env.RIDELINK_LOCAL === "1" && env.NODE_ENV !== "production" && !env.VERCEL
  );
}
export function connect() {
  if (!enabled(process.env) || !process.env.DATABASE_URL)
    throw Error("Local sharing disabled");
  return localDatabase(process.env.DATABASE_URL);
}
export async function start(db: ReturnType<typeof connect>) {
  const root = fileURLToPath(new URL("../../../.ridelink", import.meta.url));
  // Revocation must commit even when the filesystem is offline.
  const namespace = await db.namespace();
  const files = () => localFiles(root, namespace);
  const storage: Storage = {
    async get(id, kind) {
      return (await files()).get(id, kind);
    },
    async put(id, kind, data) {
      return (await files()).put(id, kind, data);
    },
    async list() {
      return (await files()).list();
    },
    async remove(id, kind) {
      return (await files()).remove(id, kind);
    },
  };
  return sharing(db.repository, storage);
}
