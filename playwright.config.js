// @ts-check
const { defineConfig, devices } = require('@playwright/test');

// Runs against the disposable WordPress the test harness starts (PHP + SQLite).
const baseURL = process.env.PLAYWRIGHT_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:8881';

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 60_000,
  use: { baseURL },
  projects: [{ name: 'wordpress', use: { ...devices['Desktop Chrome'] } }],
});
