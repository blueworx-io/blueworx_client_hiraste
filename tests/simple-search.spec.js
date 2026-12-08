// The site-wide simple search box (a round button on every page that opens it in a popup), and the
// shuffled results order.
//
// The test site has no Elementor and no Hiraste properties, so each run adds a small set-up plugin of its own
// (a "property" post type, a "destinations" taxonomy, twelve properties) and takes it away again. The set-up
// also prints the order the results widget would use, from the plugin's own seed and ORDER BY functions.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const MU_DIR = path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	register_taxonomy( 'destinations', 'property', [ 'public' => true, 'label' => 'Destinations' ] );

	add_shortcode( 'sl_esf_test_words', function () {
		return 'Results for: ' . esc_html( sl_esf_get_search_text() );
	} );

	$done = get_option( 'sl_esf_test_set_up_done' );
	if ( 'v4' === $done ) {
		return;
	}
	flush_rewrite_rules();
	// Start from none of this test's own posts (marked when made), so nothing else on the site is touched.
	foreach ( get_posts( [ 'post_type' => [ 'property', 'page' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_test_fixture', 'meta_value' => '1' ] ) as $old ) {
		wp_delete_post( $old->ID, true );
	}
	// Runs before the marker (set-up v1 to v3) made Fixture Cottage 1 to 12 without it: only on a site they set up.
	if ( $done ) {
		for ( $i = 1; $i <= 12; $i++ ) {
			foreach ( get_posts( [ 'post_type' => 'property', 'post_status' => 'any', 'numberposts' => -1, 'title' => 'Fixture Cottage ' . $i, 'meta_key' => '_sl_esf_test_fixture', 'meta_compare' => 'NOT EXISTS' ] ) as $old ) {
				wp_delete_post( $old->ID, true );
			}
		}
	}
	update_option( 'sl_esf_test_set_up_done', 'v4' );
	// A custom results page whose own text never holds the search words.
	wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Results Page', 'post_name' => 'results-page', 'post_content' => '[sl_esf_test_words]', 'meta_input' => [ '_sl_esf_test_fixture' => '1' ] ] );
	if ( ! term_exists( 'Testshire', 'destinations' ) ) {
		wp_insert_term( 'Testshire', 'destinations' );
	}
	for ( $i = 1; $i <= 12; $i++ ) {
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => 'Fixture Cottage ' . $i, 'meta_input' => [ '_sl_esf_test_fixture' => '1' ], 'post_date' => gmdate( 'Y-m-d H:i:s', time() - ( 100 - $i ) * 86400 ) ] );
		if ( $i <= 5 ) {
			wp_set_object_terms( $id, 'Testshire', 'destinations' );
		}
	}
} );
// The results page as the site's static front page, for requests that ask for it.
if ( isset( $_GET['sl_esf_front'] ) ) {
	add_filter( 'pre_option_show_on_front', function () { return 'page'; } );
	add_filter( 'pre_option_page_on_front', function () { $p = get_page_by_path( 'results-page' ); return $p ? $p->ID : 0; } );
}
add_action( 'template_redirect', function () {
	if ( isset( $_GET['sl_esf_front_id'] ) ) {
		header( 'Content-Type: text/plain' );
		$p = get_page_by_path( 'results-page' );
		echo $p ? (int) $p->ID : 0;
		exit;
	}
}, 0 );
// The filter still has the last word over the Simple Search setting, either way.
if ( isset( $_GET['sl_esf_search_filter'] ) ) {
	add_filter( 'sl_esf_show_site_search', 'on' === $_GET['sl_esf_search_filter'] ? '__return_true' : '__return_false' );
}
// Puts the Simple Search settings back to how a new site has them (nothing saved).
add_action( 'template_redirect', function () {
	if ( isset( $_GET['sl_esf_search_reset'] ) ) {
		delete_option( 'sl_esf_site_search' );
		header( 'Content-Type: text/plain' );
		echo 'reset';
		exit;
	}
}, 0 );
add_filter( 'sl_esf_site_search_action', function ( $action ) {
	return isset( $_GET['sl_esf_action'] ) ? '/results-page/' : $action;
} );
add_action( 'template_redirect', function () {
	if ( isset( $_GET['sl_esf_shortcode'] ) ) {
		echo do_shortcode( '[hiraste_simple_search action="' . sanitize_text_field( wp_unslash( $_GET['sl_esf_shortcode'] ) ) . '"]' );
		exit;
	}
	// A page link built early, as a theme does when it puts its page links above the list.
	if ( isset( $_GET['sl_esf_link'] ) ) {
		header( 'Content-Type: text/plain' );
		echo get_pagenum_link( 2 );
		exit;
	}
	if ( ! isset( $_GET['sl_esf_order'] ) ) {
		return;
	}
	$query = new WP_Query( [
		'post_type'      => 'property',
		'post_status'    => 'publish',
		'posts_per_page' => -1,
		// Only this test's own properties: any other property saved on the test site is left out.
		'meta_key'       => '_sl_esf_test_fixture',
		'meta_value'     => '1',
		'orderby'        => sl_esf_get_shuffle_orderby(),
	] );
	// What the results widget does once it shows the order.
	sl_esf_shuffle_shown();
	// What the property map does when a map is still pending.
	if ( isset( $_GET['sl_esf_map_pending'] ) ) {
		nocache_headers();
	}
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

// The properties listed on a standard WordPress results page, in the order shown.
async function listed(request, url) {
  const response = await request.get(url);
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).not.toMatch(PHP_ERROR);
  const titles = [...body.matchAll(/<a [^>]*href="[^"]*\/property\/[^"]*"[^>]*>([^<]*Fixture Cottage \d+)<\/a>/g)].map((m) => m[1].trim());
  return { titles: [...new Set(titles)], body, headers: response.headers() };
}

async function signIn(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/wp-login.php', { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.fill('#user_login', ADMIN_USER);
  await page.fill('#user_pass', ADMIN_PASS);
  await page.click('#wp-submit');
  await page.waitForURL(/wp-admin/, { waitUntil: 'commit', timeout: 60_000 });
  return { context, page };
}

// Saves the Simple Search settings through the real settings screen, as an administrator would.
async function saveSettings(admin, { enabled, position, offset }) {
  await admin.goto('/wp-admin/options-general.php?page=sl-esf-active-enhancements');
  const box = admin.locator('#sl-esf-site-search-enabled');
  if (enabled) await box.check();
  else await box.uncheck();
  if (position) await admin.selectOption('#sl-esf-site-search-position', position);
  if (offset !== undefined) await admin.fill('#sl-esf-site-search-offset', String(offset));
  await Promise.all([admin.waitForURL(/settings-updated=true/), admin.click('#sl-esf-site-search-settings [type="submit"]')]);
}

// Opens the popup from the round button and waits for the box inside it.
async function openPopup(page) {
  await page.locator('.sl-esf-search-fab').click();
  await expect(page.locator('#sl-esf-search-pop')).toBeVisible();
  await expect(page.locator('#sl-esf-search-pop .sl-esf-site-search__input')).toBeFocused();
}

test.describe.serial('Simple search and shuffled order', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the properties.
    await request.get('/', { timeout: 60_000 });
    await request.get('/?sl_esf_search_reset=1');
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_search_reset=1');
    fs.rmSync(MU_FILE, { force: true });
  });

  for (const url of ['/', '/?s=anything', '/hello-world/', '/sample-page/', '/no-such-page-here/']) {
    test(`${url} has one search button and one simple search box, in the popup and not along the top`, async ({ request }) => {
      const response = await request.get(url);
      const body = await response.text();
      expect(body).not.toMatch(PHP_ERROR);
      expect(body.match(/data-sl-esf-site-search[\s>]/g) || []).toHaveLength(1);
      expect(body.match(/data-sl-esf-search-open/g) || []).toHaveLength(1);
      expect(body).toMatch(/<input type="hidden" name="post_type" value="property"/);
      expect(body).toMatch(/<input type="search" id="sl-esf-site-search-1"[^>]*name="s"/);
      // The box is inside the popup, at the foot of the page, not printed straight after <body>.
      const dialog = body.indexOf('<dialog id="sl-esf-search-pop"');
      expect(dialog).toBeGreaterThan(0);
      expect(body.indexOf('data-sl-esf-site-search')).toBeGreaterThan(dialog);
      expect(body.indexOf('data-sl-esf-site-search')).toBeLessThan(body.indexOf('</dialog>', dialog));
    });
  }

  test('the round button opens a centred popup that closes with Escape, the close button and a click outside', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/hello-world/');
    const fab = page.locator('.sl-esf-search-fab');
    const dialog = page.locator('#sl-esf-search-pop');
    await expect(fab).toBeVisible();
    await expect(dialog).toBeHidden();
    // No bar along the top of the page: the only search box on show is none until the button is pressed.
    await expect(page.locator('.sl-esf-site-search__input')).toBeHidden();

    // Bottom right by default, 24px in from the edges.
    const spot = await fab.boundingBox();
    expect(Math.round(1280 - (spot.x + spot.width))).toBe(24);
    expect(Math.round(800 - (spot.y + spot.height))).toBe(24);
    expect(Math.round(spot.width)).toBe(56);
    expect(Math.round(spot.height)).toBe(56);
    await expect(fab).toHaveAttribute('aria-haspopup', 'dialog');

    await openPopup(page);
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(fab).toHaveAttribute('aria-expanded', 'true');
    expect(await dialog.evaluate((d) => d.matches(':modal'))).toBe(true);
    // Centred on the page.
    const box = await dialog.boundingBox();
    expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThanOrEqual(2);
    expect(Math.abs(box.y + box.height / 2 - 400)).toBeLessThanOrEqual(2);
    // The page behind does not scroll while it is open.
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(fab).toBeFocused();
    await expect(fab).toHaveAttribute('aria-expanded', 'false');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');

    await openPopup(page);
    await page.locator('.sl-esf-search-pop__close').click();
    await expect(dialog).toBeHidden();
    await expect(fab).toBeFocused();

    await openPopup(page);
    // A click inside the popup leaves it open; a click on the dimmed page around it closes it.
    await page.locator('.sl-esf-search-pop__title').click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(10, 10);
    await expect(dialog).toBeHidden();
    await expect(fab).toBeFocused();
  });

  test('on a phone the button and popup fit the screen with no sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/hello-world/');
    const fab = page.locator('.sl-esf-search-fab');
    await expect(fab).toBeVisible();
    const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await noSideways()).toBe(true);

    await openPopup(page);
    const dialog = await page.locator('#sl-esf-search-pop').boundingBox();
    expect(dialog.x).toBeGreaterThanOrEqual(0);
    expect(dialog.x + dialog.width).toBeLessThanOrEqual(390);
    const button = await page.locator('#sl-esf-search-pop .sl-esf-site-search__button').boundingBox();
    expect(button.x + button.width).toBeLessThanOrEqual(dialog.x + dialog.width);
    const input = await page.locator('#sl-esf-search-pop .sl-esf-site-search__input').boundingBox();
    expect(input.width).toBeGreaterThan(150);
    expect(await noSideways()).toBe(true);
    // 16px text, so a phone does not zoom in when the box is tapped.
    expect(await page.locator('#sl-esf-search-pop .sl-esf-site-search__input').evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
  });

  test('the box asks the same question as the Where box in Advanced Search', async ({ request }) => {
    for (const words of ['Fixture Cottage 3', 'Testshire', 'Cottage']) {
      const q = encodeURIComponent(words);
      const simple = await resultTitles(request, `post_type=property&s=${q}&shuffle=4242`);
      // What the Advanced Search form sends for the same words, with its other fields left empty.
      const advanced = await resultTitles(request, `post_type=property&s=${q}&guests=&units=&unit_boxes=&submit=&shuffle=4242`);
      expect(simple.length, `"${words}" finds something`).toBeGreaterThan(0);
      expect(simple).toEqual(advanced);
    }
    expect(await resultTitles(request, 'post_type=property&s=Testshire&shuffle=1')).toHaveLength(5);
    expect(await resultTitles(request, 'post_type=property&s=Fixture+Cottage+3&shuffle=1')).toEqual(['Fixture Cottage 3']);
  });

  test('typing words in the popup and pressing Search goes to the property results with a fresh order', async ({ page, request }) => {
    await page.goto('/hello-world/');
    await openPopup(page);
    await page.keyboard.type('Testshire');
    await Promise.all([page.waitForURL(/[?&]s=Testshire/), page.click('#sl-esf-search-pop .sl-esf-site-search__button')]);
    const url = new URL(page.url());
    expect(url.searchParams.get('post_type')).toBe('property');
    expect(Number(url.searchParams.get('shuffle'))).toBeGreaterThan(0);
    await expect(page.locator('.sl-esf-site-search__input')).toHaveValue('Testshire');
    // The same properties the Where box in Advanced Search finds for the same words.
    const shown = [...new Set((await page.content()).match(/Fixture Cottage \d+/g) || [])].sort();
    expect(shown).toHaveLength(5);
    expect(shown).toEqual(await resultTitles(request, `post_type=property&s=Testshire&guests=&units=&unit_boxes=&submit=&shuffle=${url.searchParams.get('shuffle')}`));
    // Enter in the box sends it too.
    await page.goto('/sample-page/');
    await openPopup(page);
    await page.keyboard.type('Fixture Cottage 3');
    await Promise.all([page.waitForURL(/[?&]s=Fixture/), page.keyboard.press('Enter')]);
    expect([...new Set((await page.content()).match(/Fixture Cottage \d+/g) || [])]).toEqual(['Fixture Cottage 3']);
  });

  test('the settings screen switches the button off and on and moves it, and the filter still has the last word', async ({ browser, page, request }) => {
    // A dozen admin and front-end page loads on a test site that answers one request at a time.
    test.setTimeout(300_000);
    const { context, page: admin } = await signIn(browser);
    try {
      // The settings form shows the defaults on a site that has never saved them.
      await admin.goto('/wp-admin/options-general.php?page=sl-esf-active-enhancements');
      await expect(admin.locator('#sl-esf-site-search-enabled')).toBeChecked();
      await expect(admin.locator('#sl-esf-site-search-position')).toHaveValue('bottom-right');
      await expect(admin.locator('#sl-esf-site-search-offset')).toHaveValue('24');

      await saveSettings(admin, { enabled: false });
      await expect(admin.locator('#sl-esf-site-search-enabled')).not.toBeChecked();
      const off = await (await request.get('/hello-world/')).text();
      expect(off).not.toMatch(PHP_ERROR);
      expect(off).not.toContain('data-sl-esf-search-open');
      expect(off).not.toContain('sl-esf-search-pop');
      expect(off).not.toContain('data-sl-esf-site-search');
      // The shortcode still puts a box straight into a page.
      const short = await (await request.get('/?sl_esf_shortcode=')).text();
      expect(short.match(/data-sl-esf-site-search[\s>]/g) || []).toHaveLength(1);
      expect(short).not.toContain('sl-esf-search-pop');
      // The filter can switch it back on over the setting.
      expect(await (await request.get('/hello-world/?sl_esf_search_filter=on')).text()).toContain('data-sl-esf-search-open');

      await saveSettings(admin, { enabled: true, position: 'top-left', offset: 40 });
      await expect(admin.locator('#sl-esf-site-search-position')).toHaveValue('top-left');
      await expect(admin.locator('#sl-esf-site-search-offset')).toHaveValue('40');
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/hello-world/');
      let spot = await page.locator('.sl-esf-search-fab').boundingBox();
      expect(Math.round(spot.x)).toBe(40);
      expect(Math.round(spot.y)).toBe(40);
      await openPopup(page);

      await saveSettings(admin, { enabled: true, position: 'bottom-left', offset: 0 });
      await page.goto('/hello-world/');
      spot = await page.locator('.sl-esf-search-fab').boundingBox();
      expect(Math.round(spot.x)).toBe(0);
      expect(Math.round(spot.y + spot.height)).toBe(800);

      await saveSettings(admin, { enabled: true, position: 'top-right', offset: 16 });
      await page.goto('/hello-world/');
      spot = await page.locator('.sl-esf-search-fab').boundingBox();
      expect(Math.round(1280 - (spot.x + spot.width))).toBe(16);
      expect(Math.round(spot.y)).toBe(16);
      // The filter can still switch it off over the setting.
      expect(await (await request.get('/hello-world/?sl_esf_search_filter=off')).text()).not.toContain('data-sl-esf-search-open');

      // Anything else sent to the settings is cleaned: an unknown corner or a silly distance falls back.
      await admin.goto('/wp-admin/options-general.php?page=sl-esf-active-enhancements');
      await admin.evaluate(() => {
        document.querySelector('#sl-esf-site-search-position').add(new Option('middle', 'middle'));
        document.querySelector('#sl-esf-site-search-position').value = 'middle';
        document.querySelector('#sl-esf-site-search-offset').removeAttribute('max');
      });
      await admin.fill('#sl-esf-site-search-offset', '9999');
      await Promise.all([admin.waitForURL(/settings-updated=true/), admin.click('#sl-esf-site-search-settings [type="submit"]')]);
      await expect(admin.locator('#sl-esf-site-search-position')).toHaveValue('bottom-right');
      await expect(admin.locator('#sl-esf-site-search-offset')).toHaveValue('200');
    } finally {
      await context.close();
      await request.get('/?sl_esf_search_reset=1');
    }
    // Back to the defaults: on, bottom right.
    expect(await (await request.get('/hello-world/')).text()).toContain('sl-esf-search-fab--bottom-right');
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
  test('a standard results page is shuffled by its order number, and page 2 carries on from page 1', async ({ request }) => {
    const base = '/?s=Cottage&post_type=property&shuffle=';
    const one = await listed(request, base + '111');
    const again = await listed(request, base + '111');
    expect(one.titles.length).toBeGreaterThan(1);
    expect(again.titles).toEqual(one.titles);
    expect(one.headers['cache-control'] || '').not.toContain('no-store');

    const others = new Set([one.titles.join('|')]);
    for (const seed of [222, 333, 444, 555]) {
      others.add((await listed(request, base + seed)).titles.join('|'));
    }
    expect(others.size).toBeGreaterThan(1);

    // Page 2 of the same order: no property is shown twice or left out.
    const two = await listed(request, base + '111&paged=2');
    expect(two.titles.length).toBeGreaterThan(0);
    expect([...one.titles, ...two.titles].sort()).toEqual(Array.from({ length: 12 }, (_, i) => 'Fixture Cottage ' + (i + 1)).sort());
  });

  test('a standard results page opened with no order number is random, not cached, and its page links carry the order', async ({ request }) => {
    const seen = new Set();
    for (let i = 0; i < 6; i++) {
      const page = await listed(request, '/?s=Cottage&post_type=property');
      expect(page.headers['cache-control'] || '').toContain('no-store');
      seen.add(page.titles.join('|'));
    }
    expect(seen.size).toBeGreaterThan(1);

    const first = await listed(request, '/?s=Cottage&post_type=property');
    const link = first.body.match(/href="([^"]*\/page\/2\/[^"]*)"/);
    expect(link, 'a link to page 2').toBeTruthy();
    const next = link[1].replace(/&#038;|&amp;/g, '&');
    expect(next).toMatch(/[?&]shuffle=\d+/);
    const second = await listed(request, next);
    expect([...first.titles, ...second.titles].sort()).toEqual(Array.from({ length: 12 }, (_, i) => 'Fixture Cottage ' + (i + 1)).sort());
  });

  test('a destination page is shuffled the same way', async ({ request }) => {
    const seen = new Set();
    for (let i = 0; i < 6; i++) {
      const page = await listed(request, '/destinations/testshire/');
      expect(page.titles.length).toBe(5);
      expect(page.headers['cache-control'] || '').toContain('no-store');
      seen.add(page.titles.join('|'));
    }
    expect(seen.size).toBeGreaterThan(1);
    const fixed = await listed(request, '/destinations/testshire/?shuffle=77');
    expect((await listed(request, '/destinations/testshire/?shuffle=77')).titles).toEqual(fixed.titles);
  });

  test('another no-cache header sent afterwards (a pending map) does not take no-store away', async ({ request }) => {
    const { headers } = await order(request, '&sl_esf_map_pending=1');
    expect(headers['cache-control'] || '').toContain('no-store');
  });

  test('a standard results page asked to sort keeps its sort order and stays cacheable', async ({ request }) => {
    const sorted = await listed(request, '/?s=Cottage&post_type=property&orderby=title&order=asc');
    const expected = [...sorted.titles].sort((a, b) => a.localeCompare(b));
    expect(sorted.titles.length).toBeGreaterThan(1);
    expect(sorted.titles).toEqual(expected);
    expect(sorted.headers['cache-control'] || '').not.toContain('no-store');
    expect((await listed(request, '/?s=Cottage&post_type=property&orderby=title&order=desc')).titles).toEqual(Array.from({ length: 12 }, (_, i) => 'Fixture Cottage ' + (i + 1)).sort((x, y) => y.localeCompare(x)).slice(0, 10));
  });

  test('feeds stay newest first and are not shuffled or kept out of caches', async ({ request }) => {
    const first = await request.get('/?s=Cottage&post_type=property&feed=rss2');
    const second = await request.get('/?s=Cottage&post_type=property&feed=rss2');
    expect(first.status()).toBe(200);
    const titles = (r) => [...r.matchAll(/<item>\s*<title>([^<]*)<\/title>/g)].map((m) => m[1]);
    const a = titles(await first.text());
    expect(a.length).toBeGreaterThan(1);
    expect(titles(await second.text())).toEqual(a);
    expect(first.headers()['cache-control'] || '').not.toContain('no-store');
  });

  test('several sort fields do not raise a PHP warning and keep the sort', async ({ request }) => {
    const page = await listed(request, '/?s=Cottage&post_type=property&orderby[title]=asc&orderby[date]=desc');
    expect(page.titles.length).toBeGreaterThan(1);
    expect(page.headers['cache-control'] || '').not.toContain('no-store');
  });

  test('a destination page asked only for a direction keeps that order and stays cacheable', async ({ request }) => {
    const page = await listed(request, '/destinations/testshire/?order=asc');
    expect(page.titles.length).toBe(5);
    expect(page.headers['cache-control'] || '').not.toContain('no-store');
    const again = await listed(request, '/destinations/testshire/?order=asc');
    expect(again.titles).toEqual(page.titles);
    // Oldest first: the fixtures have one day between them, in number order.
    expect(page.titles).toEqual(['Fixture Cottage 1', 'Fixture Cottage 2', 'Fixture Cottage 3', 'Fixture Cottage 4', 'Fixture Cottage 5']);
  });

  test('the box can send the search to a custom results page', async ({ request }) => {
    const form = async (url) => {
      const body = await (await request.get(url)).text();
      const start = body.indexOf('<form class="sl-esf-site-search__form"');
      const html = body.slice(start, body.indexOf('</form>', start));
      const hidden = [...html.matchAll(/<input type="hidden" name="([^"]*)" value="([^"]*)"/g)].map((m) => m[1] + '=' + m[2]);
      return { action: html.match(/action="([^"]*)"/)[1], hidden };
    };
    const plain = await form('/hello-world/');
    expect(plain.action.endsWith('/')).toBe(true);
    expect(plain.hidden).toEqual(['post_type=property']);

    const filtered = await form('/hello-world/?sl_esf_action=1');
    expect(filtered.action.endsWith('/results-page/')).toBe(true);
    // A normal page is not a property: no post_type, or WordPress would look for a property there.
    expect(filtered.hidden).toEqual([]);

    const short = await form('/?sl_esf_shortcode=' + encodeURIComponent('/other-results/'));
    expect(short.action.endsWith('/other-results/')).toBe(true);
    // A shortcode's own address comes before the filter that sets the automatic box's.
    const both = await form('/?sl_esf_action=1&sl_esf_shortcode=' + encodeURIComponent('/other-results/'));
    expect(both.action.endsWith('/other-results/')).toBe(true);

    // The address's own query string is kept as hidden fields, as a GET form drops it.
    const withQuery = await form('/?sl_esf_shortcode=' + encodeURIComponent('/?page_id=42&tab=a'));
    expect(withQuery.action.endsWith('/')).toBe(true);
    expect(withQuery.action).not.toContain('?');
    expect(withQuery.hidden).toEqual(['page_id=42', 'tab=a']);

    const external = await form('/?sl_esf_shortcode=' + encodeURIComponent('https://example.com/find/#top'));
    expect(external.action).toBe('https://example.com/find/#top');

    // An address that starts with ? is on this site, not a host name.
    const relative = await form('/?sl_esf_shortcode=' + encodeURIComponent('?page_id=42'));
    expect(relative.action).toBe(plain.action);
    expect(relative.hidden).toEqual(['page_id=42']);
    const anchored = await form('/?sl_esf_shortcode=' + encodeURIComponent('/results/#properties'));
    expect(anchored.action.endsWith('/results/#properties')).toBe(true);
    expect(anchored.action.startsWith(plain.action)).toBe(true);
    const file = await form('/?sl_esf_shortcode=' + encodeURIComponent('results.php'));
    expect(file.action).toBe(plain.action + 'results.php');
    // Anything else is read as Advanced Search's Form Action is (esc_url): a host name, with or without a dot.
    for (const [given, expected] of [
      ['search.example.com/find/', 'http://search.example.com/find/'],
      ['search.example.com./find/', 'http://search.example.com./find/'],
      ['results.cgi', 'http://results.cgi'],
    ]) {
      expect((await form('/?sl_esf_shortcode=' + encodeURIComponent(given))).action, given).toBe(expected);
    }

    // Repeated names and names with dots are sent as they are written.
    const odd = await form('/?sl_esf_shortcode=' + encodeURIComponent('/find/?tag=town&tag=beach&filter.type=a+b'));
    expect(odd.hidden).toEqual(['tag=town', 'tag=beach', 'filter.type=a b']);
  });

  test('a custom results page opens with the search words, even when its own text does not hold them', async ({ page, request }) => {
    for (const url of ['/results-page/?s=Testshire', '/results-page/?s=Testshire&post_type=property']) {
      const response = await request.get(url);
      expect(response.status(), url).toBe(200);
      const body = await response.text();
      expect(body).not.toMatch(PHP_ERROR);
      expect(body, url).toContain('Results for: Testshire');
      expect(body, url).toMatch(/<meta name=['"]robots['"][^>]*noindex/);
    }
    // The site's static front page asked for by ID stays that page; WordPress would send it on to the site's search.
    const front = await request.get('/?sl_esf_front=1&page_id=' + (await (await request.get('/?sl_esf_front_id=1')).text()).trim() + '&s=Testshire', { maxRedirects: 0 });
    expect(front.status()).toBe(200);
    expect(await front.text()).toContain('Results for: Testshire');
    // Sent from the box itself, set to the results page.
    await page.goto('/hello-world/?sl_esf_action=1');
    await openPopup(page);
    await page.fill('#sl-esf-search-pop .sl-esf-site-search__input', 'Testshire');
    const [response] = await Promise.all([page.waitForNavigation(), page.click('#sl-esf-search-pop .sl-esf-site-search__button')]);
    expect(response.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe('/results-page/');
    await expect(page.locator('body')).toContainText('Results for: Testshire');
  });

  test('a feed asked for the shuffle by name stays newest first', async ({ request }) => {
    const titles = async () => [...(await (await request.get('/?s=Cottage&post_type=property&feed=rss2&orderby=sl_esf_shuffle')).text()).matchAll(/<item>\s*<title>([^<]*)<\/title>/g)].map((m) => m[1]);
    const first = await titles();
    expect(first.slice(0, 3)).toEqual(['Fixture Cottage 12', 'Fixture Cottage 11', 'Fixture Cottage 10']);
  });

  test('asking for the shuffle by its own name is the same as no order: shuffled, and not cached', async ({ request }) => {
    const page = await listed(request, '/destinations/testshire/?orderby=sl_esf_shuffle');
    expect(page.titles.length).toBe(5);
    expect(page.headers['cache-control'] || '').toContain('no-store');
  });

  test('a sort link with a list for the direction does not raise a PHP warning', async ({ request }) => {
    const page = await listed(request, '/destinations/testshire/?order[]=asc');
    expect(page.titles.length).toBe(5);
  });

  test('the box shows the search words on a pretty search address', async ({ request }) => {
    const response = await request.get('/search/Testshire/');
    const body = await response.text();
    expect(body).not.toMatch(PHP_ERROR);
    expect(body).toMatch(/<input type="search" id="sl-esf-site-search-1"[^>]*value="Testshire"/);
  });

  test('a page link made before any result is listed already carries the order number', async ({ request }) => {
    const response = await request.get('/?s=Cottage&post_type=property&sl_esf_link=1');
    const link = (await response.text()).trim();
    expect(link).toContain('/page/2/');
    expect(link).toMatch(/shuffle=[0-9]+/);
  });
});
