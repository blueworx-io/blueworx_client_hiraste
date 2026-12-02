// @ts-check
const { defineConfig, devices } = require('@playwright/test');

// Runs against the disposable WordPress the test harness starts (PHP + SQLite, see `npm run wp:up`).
const baseURL = process.env.PLAYWRIGHT_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:8881';

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  // The test site is PHP's built-in server; a cold cache needs more than the default 30s.
  timeout: 90_000,
  use: { baseURL },
  projects: [{ name: 'wordpress', use: { ...devices['Desktop Chrome'] } }],
});
