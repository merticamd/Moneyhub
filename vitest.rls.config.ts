import { defineConfig } from "vitest/config";

// RLS-test tegen een echte Postgres; start via `npm run test:rls`
export default defineConfig({
  test: {
    include: ["tests/rls/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
