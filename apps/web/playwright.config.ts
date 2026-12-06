import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "./e2e",
  // Tests in different files run in parallel worker processes.
  fullyParallel: true,
  // A test.only left in by mistake fails CI instead of silently skipping the rest.
  forbidOnly: !!process.env.CI,
  // No automatic retries: a flaky test is a bug to fix, not to hide.
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // On failure, keep a trace (DOM snapshots, network, console) to inspect.
    trace: "retain-on-failure",
  },
  // E1: all three browser engines.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  // E2: test the production build, served by `vite preview` (which also sends
  // the cross-origin isolation headers). Playwright starts it and waits for it.
  webServer: {
    command: `pnpm build && pnpm exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
