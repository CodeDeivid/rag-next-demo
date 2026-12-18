import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Needs a real Postgres with pgvector (`pnpm db:up && pnpm db:migrate`); DATABASE_URL comes from .env or the CI env.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.integration.test.ts"],
    setupFiles: ["dotenv/config"],
    fileParallelism: false, // the files share one database
    testTimeout: 30_000,
  },
});
