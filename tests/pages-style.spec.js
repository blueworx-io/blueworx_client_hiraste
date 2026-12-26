// The page sizes the site CSS uses come from the plugin, so every page has them.
const { test, expect } = require('@playwright/test');

test('the page sizes load on the front end', async ({ page }) => {
  await page.goto('/', { timeout: 90_000 });
  await expect(page.locator('link#sl-esf-pages-css')).toHaveAttribute('href', /assets\/sl-esf-pages\.css/);
  const width = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hr-pages-width').trim());
  expect(width).toBe('1280px');
});
