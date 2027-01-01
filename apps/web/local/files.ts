import {
  mkdir,
  open,
  unlink,
  readdir,
  lstat,
  realpath,
} from "node:fs/promises";
import { constants } from "node:fs";
import { join, resolve } from "node:path";
import { defaultLimits } from "@ridelink/gpx-core";
export type Kind = "clean" | "original";
export interface Storage {
  put(id: string, kind: Kind, data: Uint8Array): Promise<void>;
  get(id: string, kind: Kind): Promise<Uint8Array>;
  remove(id: string, kind: Kind): Promise<void>;
  list(): Promise<{ id: string; kind: Kind }[]>;
}
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export async function localFiles(
  root: string,
  namespace: string,
): Promise<Storage> {
  if (!uuid.test(namespace)) throw Error("Invalid namespace");
  root = resolve(root);
  const dir = resolve(root, namespace);
  await mkdir(root, { recursive: true, mode: 0o700 });
  if ((await lstat(root)).isSymbolicLink())
    throw Error("Invalid data directory");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (
    (await realpath(dir)) !== join(await realpath(root), namespace) ||
    (await lstat(dir)).mode & 0o077
  )
    throw Error("Unsafe permissions");
  function path(id: string, kind: Kind) {
    if (!uuid.test(id) || !(kind === "clean" || kind === "original"))
      throw Error("Invalid key");
    return join(dir, id + ".rl-" + kind);
  }
  return {
    async put(id, kind, data) {
      const file = await open(path(id, kind), "wx", 0o600);
      try {
        await file.writeFile(data);
        await file.sync();
      } finally {
        await file.close();
      }
    },
    async get(id, kind) {
      const file = await open(
        path(id, kind),
        constants.O_RDONLY | constants.O_NOFOLLOW,
      );
      try {
        const stat = await file.stat();
        if (!stat.isFile() || stat.size > defaultLimits.bytes || !stat.size)
          throw Error("Invalid file");
        return await file.readFile();
      } finally {
        await file.close();
      }
    },
    async remove(id, kind) {
      try {
        await unlink(path(id, kind));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    },
    async list() {
      const keys: { id: string; kind: Kind }[] = [];
      for (const name of await readdir(dir)) {
        const [id, kind, ...rest] = name.split(".rl-");
        if (
          !rest.length &&
          id &&
          uuid.test(id) &&
          (kind === "clean" || kind === "original")
        )
          keys.push({ id, kind });
      }
      return keys;
    },
  };
}
