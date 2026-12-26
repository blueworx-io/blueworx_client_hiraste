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
// Stands in for a site header printed on wp_body_open, as Spectra's is.
add_action( 'wp_body_open', function () { echo '<div id="sl-esf-test-site-header"></div>'; }, 5 );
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

  test('the box comes before a site header printed on the same hook', async ({ request }) => {
    const body = await (await request.get('/')).text();
    const header = body.indexOf('id="sl-esf-test-site-header"');
    test.skip(header < 0, 'this test theme does not call wp_body_open');
    expect(body.indexOf('data-sl-esf-site-search')).toBeGreaterThan(-1);
    expect(body.indexOf('data-sl-esf-site-search')).toBeLessThan(header);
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
    await page.fill('.sl-esf-site-search__input', 'Testshire');
    const [response] = await Promise.all([page.waitForNavigation(), page.click('.sl-esf-site-search__button')]);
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
