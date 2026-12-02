import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    // Several tests run the full validator + simulators; under parallel load on a
    // slow machine the 5s default is too tight. Hung tests still fail at 30s.
    testTimeout: 30_000,
    include: ["tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["engine/**/*.ts"],
      thresholds: {
        lines: 90,
      },
    },
  },
});
