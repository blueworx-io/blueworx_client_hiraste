// Hiraste's typefaces are offered to the theme's Design screen only when their files ship with the plugin, and Square
// Peg is given to the whole site as --font-script. The site's --hr-* values load on every page.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-fonts-set-up.php');
const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts', 'hiraste');
const FAKE = ['square-peg-400.woff2', 'merriweather-400.woff2'];

const SET_UP = `<?php
add_action( 'init', function () {
	if ( isset( $_GET['sl_esf_fonts'] ) ) {
		wp_send_json( array_map( function ( $f ) { return $f['stack']; }, (array) apply_filters( 'blueworx_design_fonts', [] ) ) );
	}
}, 120 );
`;

const shipped = () => fs.existsSync(FONT_DIR) && fs.readdirSync(FONT_DIR).some((f) => f.endsWith('.woff2'));

test.describe.serial('Hiraste fonts', () => {
  const made = [];

  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async () => {
    for (const f of made) fs.rmSync(f, { force: true });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('a font is offered only when all its files are present', async ({ request }) => {
    test.skip(shipped(), 'the real font files are in place');
    let fonts = await (await request.get('/?sl_esf_fonts=1')).json();
    expect(Object.keys(fonts)).toEqual([]);

    fs.mkdirSync(FONT_DIR, { recursive: true });
    for (const f of FAKE) {
      const p = path.join(FONT_DIR, f);
      fs.writeFileSync(p, 'x');
      made.push(p);
    }
    fonts = await (await request.get('/?sl_esf_fonts=1')).json();
    // Square Peg has its one file; Merriweather still lacks its 700 file.
    expect(fonts).toEqual({ 'square-peg': '"Square Peg", cursive' });
  });

  test('with the real files in place, all three fonts are offered', async ({ request }) => {
    test.skip(!shipped() || made.length > 0, 'the real font files are not in place');
    const fonts = await (await request.get('/?sl_esf_fonts=1')).json();
    expect(fonts).toEqual({
      merriweather: '"Merriweather", Georgia, "Times New Roman", serif',
      'nunito-sans': '"Nunito Sans", system-ui, -apple-system, "Segoe UI", sans-serif',
      'square-peg': '"Square Peg", cursive',
    });
  });

  test('Square Peg is the site-wide script font', async ({ page }) => {
    test.skip(!shipped() && made.length === 0, 'no Square Peg file');
    await page.goto('/');
    const value = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-script').trim());
    expect(value).toBe('"Square Peg", cursive');
  });

  test('the site values from live load on every page', async ({ page }) => {
    for (const url of ['/', '/?s=devon']) {
      await page.goto(url);
      await expect(page.locator('link#sl-esf-hiraste-tokens-css')).toHaveCount(1);
      const tracking = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hr-tracking').trim());
      expect(tracking).toBe('0.05em');
    }
  });
});
