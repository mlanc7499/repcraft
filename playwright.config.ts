import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    // Most tests start past the first-run welcome; onboarding.spec.ts clears this to test it.
    storageState: "tests/e2e/onboarded.json",
    ...devices["iPhone 13"],
    browserName: "chromium",
    defaultBrowserType: "chromium",
    launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined },
  },
  projects: [
    { name: "iphone", use: {}, testIgnore: /\/responsive\.spec\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } }, testMatch: /\/responsive\.spec\.ts/ },
  ],
  webServer: {
    command: `npx serve out -l ${PORT} --no-clipboard`,
    port: PORT,
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
