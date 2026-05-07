import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "collector/src/**/*.test.ts", "convex/**/*.test.ts", "tests_data/**/*.test.ts"],
    exclude: ["e2e/**", "node_modules/**", "dist/**", "collector/dist/**"],
  },
});
