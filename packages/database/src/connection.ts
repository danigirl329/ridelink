import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// Server only. The caller owns the connection lifetime.
export function openDatabase(url: string) {
  if (!["postgres:", "postgresql:"].includes(new URL(url).protocol))
    throw new Error("Expected a PostgreSQL URL");
  const client = postgres(url);
  return { db: drizzle(client), close: () => client.end() };
}
