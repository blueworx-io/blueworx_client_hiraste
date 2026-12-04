// @ts-check
const { test, expect } = require('@playwright/test');

// Search and results pages must build without errors. These pages used to hang
// for minutes when a template rendered itself or a search read data one
// property at a time.
const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;

test.describe('Hiraste Travel front end', () => {
  for (const path of ['/', '/?s=test', '/?s=test&guests=4&units=2', '/?s=test&unit_boxes=4,2/2,1']) {
    test(`${path} loads quickly and without PHP errors`, async ({ request }) => {
      const started = Date.now();
      const response = await request.get(path);
      const body = await response.text();

      expect(response.status()).toBe(200);
      expect(body).not.toMatch(PHP_ERROR);
      expect(Date.now() - started).toBeLessThan(30_000);
    });
  }

  test('a search page with an order number is not marked no-store when no map is pending', async ({ request }) => {
    // No property has a short map link on a fresh site, so nothing is pending. (A search with no order number is marked no-store on purpose, so its order can change.)
    const response = await request.get('/?s=test&shuffle=123');
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control'] || '').not.toContain('no-store');
  });

  test('the Where box suggestions endpoint answers', async ({ request }) => {
    const response = await request.get('/?rest_route=/sl-esf/v1/suggest&q=abc');
    expect(response.status()).toBe(200);
    const json = await response.json();
    expect(json).toHaveProperty('destinations');
    expect(json).toHaveProperty('properties');
  });
});
