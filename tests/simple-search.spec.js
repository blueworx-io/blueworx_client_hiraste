// The site-wide simple search box, and the shuffled results order.
//
// The test site has no Elementor and no Hiraste properties, so each run adds a small set-up plugin of its own
// (a "property" post type, a "destinations" taxonomy, twelve properties) and takes it away again. The set-up
// also prints the order the results widget would use, from the plugin's own seed and ORDER BY functions.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	register_taxonomy( 'destinations', 'property', [ 'public' => true, 'label' => 'Destinations' ] );

	if ( get_option( 'sl_esf_test_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_test_set_up_done', 1 );
	wp_insert_term( 'Testshire', 'destinations' );
	for ( $i = 1; $i <= 12; $i++ ) {
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => 'Fixture Cottage ' . $i ] );
		if ( $i <= 5 ) {
			wp_set_object_terms( $id, 'Testshire', 'destinations' );
		}
	}
} );
add_action( 'template_redirect', function () {
	if ( ! isset( $_GET['sl_esf_order'] ) ) {
		return;
	}
	$query = new WP_Query( [
		'post_type'      => 'property',
		'post_status'    => 'publish',
		'posts_per_page' => -1,
		'orderby'        => sl_esf_get_shuffle_orderby(),
	] );
	header( 'Content-Type: text/plain' );
	echo implode( '|', wp_list_pluck( $query->posts, 'post_title' ) );
	exit;
}, 1 );
`;

async function order(request, query = '') {
  const response = await request.get('/?sl_esf_order=1' + query);
  expect(response.status()).toBe(200);
  return { text: (await response.text()).trim(), headers: response.headers() };
}

async function resultTitles(request, query) {
  const response = await request.get('/?' + query);
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).not.toMatch(PHP_ERROR);
  const titles = [...body.matchAll(/<a [^>]*href="[^"]*\/property\/[^"]*"[^>]*>([^<]*Fixture Cottage \d+)<\/a>/g)].map((m) => m[1].trim());
  return [...new Set(titles)].sort();
}

test.describe.serial('Simple search and shuffled order', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the properties.
    await request.get('/', { timeout: 60_000 });
  });

  test.afterAll(() => {
    fs.rmSync(MU_FILE, { force: true });
  });

  for (const url of ['/', '/?s=anything', '/hello-world/', '/sample-page/', '/no-such-page-here/']) {
    test(`${url} shows one simple search box`, async ({ request }) => {
      const response = await request.get(url);
      const body = await response.text();
      expect(body).not.toMatch(PHP_ERROR);
      expect(body.match(/data-sl-esf-site-search/g) || []).toHaveLength(1);
      expect(body).toMatch(/<input type="hidden" name="post_type" value="property"/);
      expect(body).toMatch(/<input type="search" id="sl-esf-site-search-1"[^>]*name="s"/);
    });
  }

  test('the box asks the same question as the Where box in Advanced Search', async ({ request }) => {
    for (const words of ['Fixture Cottage 3', 'Testshire', 'Cottage']) {
      const q = encodeURIComponent(words);
      const simple = await resultTitles(request, `post_type=property&s=${q}`);
      // What the Advanced Search form sends for the same words, with its other fields left empty.
      const advanced = await resultTitles(request, `post_type=property&s=${q}&guests=&units=&unit_boxes=&submit=&shuffle=4242`);
      expect(simple.length, `"${words}" finds something`).toBeGreaterThan(0);
      expect(simple).toEqual(advanced);
    }
    expect(await resultTitles(request, 'post_type=property&s=Testshire')).toHaveLength(5);
    expect(await resultTitles(request, 'post_type=property&s=Fixture+Cottage+3')).toEqual(['Fixture Cottage 3']);
  });

  test('typing words and pressing Search goes to the property results with a fresh order', async ({ page }) => {
    await page.goto('/hello-world/');
    await page.fill('.sl-esf-site-search__input', 'Testshire');
    await Promise.all([page.waitForURL(/[?&]s=Testshire/), page.click('.sl-esf-site-search__button')]);
    const url = new URL(page.url());
    expect(url.searchParams.get('post_type')).toBe('property');
    expect(Number(url.searchParams.get('shuffle'))).toBeGreaterThan(0);
    await expect(page.locator('.sl-esf-site-search__input')).toHaveValue('Testshire');
  });

  test('a visit with no order number gets a different order each time and is kept out of caches', async ({ request }) => {
    const seen = new Set();
    for (let i = 0; i < 6; i++) {
      const { text, headers } = await order(request);
      expect(text.split('|')).toHaveLength(12);
      expect(headers['cache-control'] || '').toContain('no-store');
      seen.add(text);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  test('an order number gives the same order each time, can be cached, and another number gives another order', async ({ request }) => {
    const first = await order(request, '&shuffle=123');
    const again = await order(request, '&shuffle=123');
    expect(again.text).toBe(first.text);
    expect(first.text.split('|')).toHaveLength(12);
    expect(first.headers['cache-control'] || '').not.toContain('no-store');

    const others = new Set();
    for (const seed of [456, 789, 31337, 99999]) {
      others.add((await order(request, `&shuffle=${seed}`)).text);
    }
    others.add(first.text);
    expect(others.size).toBeGreaterThan(1);
  });

  test('a bad order number is treated as none', async ({ request }) => {
    for (const bad of ['abc', '0', '1000000', '[]=1']) {
      const { headers } = await order(request, `&shuffle${bad.startsWith('[') ? '' : '='}${bad}`);
      expect(headers['cache-control'] || '', `shuffle=${bad}`).toContain('no-store');
    }
  });
});
