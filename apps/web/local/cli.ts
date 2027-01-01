import { open } from "node:fs/promises";
import { defaultLimits } from "@ridelink/gpx-core";
import { connect, start } from "./runtime.ts";
import { Rejected } from "./service.ts";

async function main() {
  const [command, id, path, confirm] = process.argv.slice(2);
  const db = connect();
  try {
    if (command === "migrate") {
      await db.migrate();
      console.log("Local schema ready.");
      return;
    }
    const rides = await start(db);
    if (command === "expired") {
      const expired = await rides.expired();
      console.log(expired.length + " expired rides");
      for (const r of expired)
        console.log("…" + r.shareId.slice(-8), r.expiresAt.toISOString());
      return;
    }
    let complete: boolean;
    if (command === "cleanup") {
      const result = await rides.cleanup();
      console.log("Purged ride rows:", result.purged);
      complete = result.complete;
    } else if (command === "delete" && id && path === "--confirm") {
      complete = await rides.remove(id);
    } else if (command === "replace" && id && path) {
      const file = await open(path, "r");
      try {
        const stat = await file.stat();
        if (!stat.isFile() || stat.size > defaultLimits.bytes)
          throw new Rejected("Invalid file size.");
        complete = await rides.replace(
          id,
          await file.readFile(),
          confirm === "--accept-loss",
        );
      } finally {
        await file.close();
      }
    } else
      throw new Rejected(
        "Use migrate, expired, cleanup, delete ID --confirm or replace ID FILE [--accept-loss].",
      );
    if (!complete)
      throw new Rejected(
        "Database change committed. Physical cleanup incomplete. Retry cleanup.",
      );
    console.log("Change committed and cleanup complete.");
  } finally {
    await db.close();
  }
}
main().catch((error) => {
  console.error(
    error instanceof Rejected
      ? error.message
      : "Operation failed. Check local configuration, storage and database. Run cleanup after recovery.",
  );
  process.exitCode = 1;
});
