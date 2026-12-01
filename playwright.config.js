// @ts-check
const { defineConfig, devices } = require('@playwright/test');

// The suite runs against a disposable real WordPress that the run provisions itself
// (PHP + SQLite, see `npm run wp:up`). PLAYWRIGHT_BASE_URL points at it.
const baseURL = process.env.PLAYWRIGHT_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:8881';

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  // The test site is PHP's built-in server; a cold cache needs more than the default 30s.
  timeout: 90_000,
  workers: 1,
  use: { baseURL },
  projects: [{ name: 'wordpress', use: { ...devices['Desktop Chrome'] } }],
});
