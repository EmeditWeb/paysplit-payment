import { defineConfig } from "drizzle-kit";

// Migrations are generated from src/schema.ts and committed; `pnpm db:migrate` applies them to DATABASE_URL.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
});
