import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4177",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4177",
    url: "http://127.0.0.1:4177",
    reuseExistingServer: !process.env.CI,
    env: {
      VITE_MOCK_UI: "true",
      VITE_CONVEX_URL: "http://mock.local",
    },
  },
  projects: [
    { name: "edge-desktop", use: { ...devices["Desktop Chrome"], channel: "msedge" } },
    { name: "mobile-chrome", use: { ...devices["Pixel 5"] } },
  ],
});
