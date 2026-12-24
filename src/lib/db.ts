import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";
import { withStrictSsl } from "@/lib/database-url";

const globalForDb = globalThis as unknown as { quireDb?: PrismaClient };

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");
  }
  return new PrismaClient({
    // Opening a connection takes several round trips, so idle ones are kept a while.
    adapter: new PrismaPg({
      connectionString: withStrictSsl(connectionString),
      idleTimeoutMillis: 5 * 60_000,
      keepAlive: true,
    }),
  });
}

// Created on first use so that `next build` does not need a database.
export const db = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = (globalForDb.quireDb ??= createClient());
    const value = Reflect.get(client, property);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
