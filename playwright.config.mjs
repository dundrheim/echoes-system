import { defineConfig } from "@playwright/test";

const FOUNDRY_URL = process.env.FOUNDRY_URL || "http://localhost:30000";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: {
    timeout: 15_000
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
    ["json", { outputFile: "test-results/playwright-results.json" }]
  ],
  outputDir: "test-results",
  use: {
    baseURL: FOUNDRY_URL,
    headless: process.env.PW_HEADLESS !== "false",
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000
  },
  projects: [
    {
      name: "chromium-foundry-v14",
      use: {
        browserName: "chromium"
      }
    }
  ]
});
