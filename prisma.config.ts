import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: [".env.local", ".env"], quiet: true });

// Neon's pooled host cannot run migrations reliably, so the CLI talks to the
// direct host. It is the same address without the "-pooler" suffix.
const databaseUrl = (process.env.DATABASE_URL ?? "").replace("-pooler.", ".");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: { url: databaseUrl },
});
