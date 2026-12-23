import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: { PGLITE_DIR: "memory://", APP_SECRET: "secret-de-test-uniquement-0123456789", AI_PROVIDER: "local", DEMO_MODE: "true" },
  },
});
