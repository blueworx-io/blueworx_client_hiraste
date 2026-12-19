// Page speed: block styles only for blocks on the page, trimmed Google Fonts, the icon font's font-display,
// the homepage hero image, and labelled search drop-downs.
//
// The test site has no SureCart, Spectra or Elementor, so each run adds a small set-up plugin of its own: it
// sets WordPress to load every block style (as the live site does today), registers stand-in blocks named like
// SureCart's and Spectra's, prints a "header" block at wp_body_open, makes a few pages, and takes it all away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const CONTENT_DIR = path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content');
const MU_DIR = path.join(CONTENT_DIR, 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-performance.php');
const ASSET_DIR = path.join(MU_DIR, 'sl-esf-test-assets');

const SET_UP = `<?php
// The site as it is today: every block style loads, used or not (late, to win over this block theme's own settings).
add_filter( 'should_load_separate_core_block_assets', '__return_false', 9000 );
add_filter( 'should_load_block_assets_on_demand', '__return_false', 9000 );

// Switch every speed-up off for a request, the way a site would with its filters.
if ( isset( $_GET['sl_t_off'] ) ) {
	add_filter( 'sl_esf_load_block_styles_on_demand', '__return_false' );
	add_filter( 'sl_esf_trim_google_fonts', '__return_false' );
	add_filter( 'sl_esf_icon_font_display_swap', '__return_false' );
	add_filter( 'sl_esf_preload_hero_image', '__return_false' );
}

add_action( 'init', function () {
	$blocks = [
		'surecart/test-used'    => 'sl-t-sc-used',
		'surecart/test-unused'  => 'sl-t-sc-unused',
		'spectra/test-header'   => 'sl-t-header',
		'spectra/test-unused'   => 'sl-t-spectra-unused',
	];
	foreach ( $blocks as $name => $handle ) {
		wp_register_style( $handle, 'https://example.test/css/' . $handle . '.css', [], null );
		register_block_type( $name, [
			'api_version'     => 3,
			'style'           => $handle,
			'render_callback' => function () use ( $handle ) {
				return '<p class="' . esc_attr( $handle ) . '">' . esc_html( $handle ) . '</p>';
			},
		] );
	}
	register_post_type( 'sc_product', [ 'public' => true, 'label' => 'Products', 'rewrite' => [ 'slug' => 'sc-product' ] ] );

	add_shortcode( 'sl_t_selects', function () {
		ob_start();
		sl_esf_render_count_select( 'sl-t-guests', 'guests', 'Guests', 'Any Guests', 5, 'Guest', 'Guests', 2 );
		sl_esf_render_count_select( 'sl-t-units', 'units', 'Units', 'Any Units', 3, 'Unit', 'Units', 0 );
		return ob_get_clean();
	} );

	if ( 'v1' === get_option( 'sl_esf_perf_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_perf_set_up_done', 'v1' );
	$make = function ( $type, $slug, $content, $meta = [] ) {
		return wp_insert_post( [ 'post_type' => $type, 'post_status' => 'publish', 'post_title' => $slug, 'post_name' => $slug, 'post_content' => $content, 'meta_input' => $meta + [ '_sl_esf_perf_fixture' => '1' ] ] );
	};
	$make( 'page', 'sl-t-plain', '<!-- wp:paragraph --><p>Nothing special here.</p><!-- /wp:paragraph -->' );
	$make( 'page', 'sl-t-content', '<!-- wp:surecart/test-used /-->' );
	$make( 'page', 'sl-t-selects', '[sl_t_selects]' );
	// Checkout pages made with SureCart's form block or its shortcode, not set as the default checkout.
	$make( 'page', 'sl-t-form-block', '<!-- wp:surecart/form {"id":1} /-->' );
	$make( 'page', 'sl-t-form-shortcode', '[sc_form id="1"]' );
	// A checkout form kept in a synced pattern: the page holds only a reference to it.
	$pattern = $make( 'wp_block', 'sl-t-form-pattern-block', '<!-- wp:surecart/form {"id":1} /-->' );
	$make( 'page', 'sl-t-form-pattern', '<!-- wp:block {"ref":' . $pattern . '} /-->' );
	// The shortcode shown as an example, not used.
	$make( 'page', 'sl-t-form-example', '[[sc_form id="1"]]' );
	// The form sixty patterns down, each reference written with spaces, as the block parser allows.
	$deep = $make( 'wp_block', 'sl-t-deep-end', '<!-- wp:surecart/form {"id":1} /-->' );
	for ( $i = 60; $i >= 1; $i-- ) {
		$deep = $make( 'wp_block', 'sl-t-deep-' . $i, '<!-- wp:block { "ref" : ' . $deep . ' } /-->' );
	}
	$make( 'page', 'sl-t-form-deep', '<!-- wp:block { "ref" : ' . $deep . ' } /-->' );
	// The long spelling of a pattern reference, and a pattern whose password is "0" (which WordPress counts as none).
	$long = $make( 'wp_block', 'sl-t-long-spelling-pattern', '<!-- wp:surecart/form {"id":1} /-->' );
	$make( 'page', 'sl-t-form-core-block', '<!-- wp:core/block {"ref":' . $long . '} /-->' );
	$zero = $make( 'wp_block', 'sl-t-zero-password-pattern', '<!-- wp:surecart/form {"id":1} /-->' );
	wp_update_post( [ 'ID' => $zero, 'post_password' => '0' ] );
	$make( 'page', 'sl-t-form-zero-password', '<!-- wp:block {"ref":' . $zero . '} /-->' );
	// WordPress also takes a whole number written in quotes or with ".0".
	foreach ( [ 'quoted' => '"' . $long . '"', 'decimal' => $long . '.0', 'quoted-decimal' => '"' . $long . '.0"' ] as $kind => $ref ) {
		$make( 'page', 'sl-t-form-ref-' . $kind, '<!-- wp:block {"ref":' . $ref . '} /-->' );
	}
	// A reference that is not a whole number is not a pattern for WordPress.
	$make( 'page', 'sl-t-form-bad-ref', '<!-- wp:block {"ref":"' . $long . 'abc"} /-->' );
	// A draft pattern is not shown by WordPress, so its form does not make a checkout page.
	$draft = $make( 'wp_block', 'sl-t-form-draft-pattern', '<!-- wp:surecart/form {"id":1} /-->' );
	wp_update_post( [ 'ID' => $draft, 'post_status' => 'draft' ] );
	$make( 'page', 'sl-t-form-draft', '<!-- wp:block {"ref":' . $draft . '} /-->' );
	// A page whose hero is one of the plugin's own bundled pictures, given as a path.
	$make( 'page', 'sl-t-hero-block', '<!-- wp:hiraste/section-hero {"title":"Hero","imageUrl":"list-with-us/hero.jpg"} /-->' );
	$checkout = $make( 'page', 'sl-t-checkout', '<!-- wp:paragraph --><p>Checkout.</p><!-- /wp:paragraph -->' );
	update_option( 'surecart_checkout_page_id', $checkout );
	$make( 'sc_product', 'sl-t-product', '<!-- wp:paragraph --><p>A product.</p><!-- /wp:paragraph -->' );

	$base = home_url( '/wp-content/uploads/' );
	$data = [ [ 'id' => 'a1', 'elType' => 'container', 'settings' => [], 'elements' => [
		[ 'id' => 'b2', 'elType' => 'container', 'settings' => [
			'background_background'   => 'classic',
			'background_image'        => [ 'url' => $base . 'home_background.png', 'id' => 0 ],
			'background_image_mobile' => [ 'url' => $base . 'home_background-mobile.png', 'id' => 0 ],
		], 'elements' => [] ],
	] ], [ 'id' => 'c3', 'elType' => 'container', 'settings' => [ 'background_image' => [ 'url' => $base . 'second-section.png' ] ], 'elements' => [] ] ];
	$make(
		'page',
		'sl-t-home',
		'<!-- wp:html --><img src="' . $base . 'home_background.png" width="1200" height="600" alt="" loading="lazy"><img src="' . $base . 'other.png" width="1200" height="600" alt="" loading="lazy"><!-- /wp:html -->',
		[ '_elementor_data' => wp_slash( wp_json_encode( $data ) ) ]
	);
} );

// The "header", drawn at wp_body_open the way the live Spectra header is.
add_action( 'wp_body_open', function () {
	echo do_blocks( '<!-- wp:spectra/test-header /-->' );
} );

// Google Fonts as the theme and Elementor ask for them today, in two requests; and the icon font.
add_action( 'wp_enqueue_scripts', function () {
	wp_enqueue_style( 'sl-t-gf-one', 'https://fonts.googleapis.com/css?family=Merriweather:100,100italic,300,400,700,900|Nunito+Sans:200,300,400,600,700,800,900&display=auto', [], null );
	wp_enqueue_style( 'sl-t-gf-two', 'https://fonts.googleapis.com/css2?family=Square+Peg&display=swap', [], null );
	// The same other family asked for twice, once with no weight (the regular one) and once bold: both must stay.
	wp_enqueue_style( 'sl-t-gf-three', 'https://fonts.googleapis.com/css?family=Roboto', [], null );
	wp_enqueue_style( 'sl-t-gf-four', 'https://fonts.googleapis.com/css?family=Roboto:700', [], null );
	// A print-only font request must not be merged into the screen one.
	wp_enqueue_style( 'sl-t-gf-print', 'https://fonts.googleapis.com/css2?family=Lobster&display=swap', [], null, 'print' );
	wp_enqueue_style( 'sl-t-themify', content_url( 'mu-plugins/sl-esf-test-assets/themify-icons.css' ), [], null );
} );

// The home page as the front page, for requests that ask for it.
if ( isset( $_GET['sl_t_front'] ) ) {
	add_filter( 'pre_option_show_on_front', function () { return 'page'; } );
	add_filter( 'pre_option_page_on_front', function () { $p = get_page_by_path( 'block' === $_GET['sl_t_front'] ? 'sl-t-hero-block' : 'sl-t-home' ); return $p ? $p->ID : 0; } );
}

// What the two block-style filters say, on the front end and in admin-ajax.
function sl_t_flags() {
	header( 'Content-Type: text/plain' );
	echo ( apply_filters( 'should_load_separate_core_block_assets', false ) ? 'yes' : 'no' ) . '|' . ( apply_filters( 'should_load_block_assets_on_demand', false ) ? 'yes' : 'no' );
	exit;
}
add_action( 'template_redirect', function () {
	if ( isset( $_GET['sl_t_flags'] ) ) {
		sl_t_flags();
	}
	// Take the fixtures away.
	if ( isset( $_GET['sl_t_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'page', 'sc_product', 'wp_block' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_perf_fixture', 'meta_value' => '1' ] ) as $p ) {
			wp_delete_post( $p->ID, true );
		}
		delete_option( 'sl_esf_perf_set_up_done' );
		delete_option( 'surecart_checkout_page_id' );
		header( 'Content-Type: text/plain' );
		echo 'cleaned';
		exit;
	}
}, 0 );
add_action( 'wp_ajax_nopriv_sl_t_flags', 'sl_t_flags' );
`;

const THEMIFY_CSS = `@font-face{font-family:'themify';src:url('fonts/themify.eot?-fvbane');src:url('fonts/themify.woff?-fvbane') format('woff'),url('fonts/themify.ttf?-fvbane') format('truetype');font-weight:normal;font-style:normal;}
[class^="ti-"]{font-family:'themify'}
`;

async function get(request, url) {
  const response = await request.get(url);
  const body = await response.text();
  expect(body).not.toMatch(PHP_ERROR);
  return { status: response.status(), body };
}

const hasStyle = (body, handle) => new RegExp(`id=['"]${handle}-css['"]`).test(body);

test.describe.serial('Page speed', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(ASSET_DIR, { recursive: true });
    fs.writeFileSync(path.join(ASSET_DIR, 'themify-icons.css'), THEMIFY_CSS);
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the pages.
    await request.get('/', { timeout: 60_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_t_cleanup=1', { timeout: 60_000 }).catch(() => {});
    fs.rmSync(MU_FILE, { force: true });
    fs.rmSync(ASSET_DIR, { recursive: true, force: true });
  });

  test('a page with no SureCart blocks loads no SureCart block stylesheets', async ({ request }) => {
    const { status, body } = await get(request, '/?pagename=sl-t-plain');
    expect(status).toBe(200);
    expect(hasStyle(body, 'sl-t-sc-used')).toBe(false);
    expect(hasStyle(body, 'sl-t-sc-unused')).toBe(false);
    expect(hasStyle(body, 'sl-t-spectra-unused')).toBe(false);
  });

  test('a block in the content still gets its styles, and so does one printed at wp_body_open', async ({ request }) => {
    const { body } = await get(request, '/?pagename=sl-t-content');
    expect(body).toContain('class="sl-t-sc-used"');
    expect(hasStyle(body, 'sl-t-sc-used')).toBe(true);
    // Not a block the page does not use.
    expect(hasStyle(body, 'sl-t-sc-unused')).toBe(false);
    // The header block, drawn at wp_body_open.
    expect(body).toContain('class="sl-t-header"');
    expect(hasStyle(body, 'sl-t-header')).toBe(true);
  });

  test('the header block styles load on every kind of page, including the not-found page and the front page', async ({ request }) => {
    for (const url of ['/?pagename=sl-t-plain', '/?pagename=this-page-does-not-exist-sl-t', '/?sl_t_front=1', '/?s=nothing']) {
      const { body } = await get(request, url);
      expect(body, url).toContain('class="sl-t-header"');
      expect(hasStyle(body, 'sl-t-header'), url).toBe(true);
    }
    const notFound = await request.get('/?pagename=this-page-does-not-exist-sl-t');
    expect(notFound.status()).toBe(404);
  });

  test('SureCart pages (checkout, product) load all SureCart block styles as before, and nothing else extra', async ({ request }) => {
    for (const url of ['/?pagename=sl-t-checkout', '/?post_type=sc_product&name=sl-t-product', '/?pagename=sl-t-form-block', '/?pagename=sl-t-form-shortcode', '/?pagename=sl-t-form-pattern', '/?pagename=sl-t-form-deep', '/?pagename=sl-t-form-core-block', '/?pagename=sl-t-form-zero-password', '/?pagename=sl-t-form-ref-quoted', '/?pagename=sl-t-form-ref-decimal', '/?pagename=sl-t-form-ref-quoted-decimal']) {
      const { status, body } = await get(request, url);
      expect(status, url).toBe(200);
      expect(hasStyle(body, 'sl-t-sc-used'), url).toBe(true);
      expect(hasStyle(body, 'sl-t-sc-unused'), url).toBe(true);
      expect(hasStyle(body, 'sl-t-spectra-unused'), url).toBe(false);
      expect(hasStyle(body, 'sl-t-header'), url).toBe(true);
    }
  });

  test('a page that only shows the checkout shortcode as an example, a draft pattern or a bad pattern reference, does not count as a checkout page', async ({ request }) => {
    for (const url of ['/?pagename=sl-t-form-example', '/?pagename=sl-t-form-draft', '/?pagename=sl-t-form-bad-ref']) {
      const { status, body } = await get(request, url);
      expect(status, url).toBe(200);
      expect(hasStyle(body, 'sl-t-sc-unused'), url).toBe(false);
      expect(hasStyle(body, 'sl-t-sc-used'), url).toBe(false);
    }
  });

  test('the block-style filters are on for visitors, and off in admin and in the Elementor preview', async ({ request }) => {
    expect((await get(request, '/?sl_t_flags=1')).body.trim()).toBe('yes|yes');
    expect((await get(request, '/?sl_t_flags=1&elementor-preview=1')).body.trim()).toBe('no|no');
    expect((await get(request, '/wp-admin/admin-ajax.php?action=sl_t_flags')).body.trim()).toBe('no|no');
  });

  test('only the listed Google Fonts weights are requested, in one request with display=swap', async ({ request }) => {
    const { body } = await get(request, '/?pagename=sl-t-plain');
    const tags = [...body.matchAll(/<link[^>]*rel=['"]stylesheet['"][^>]*fonts\.googleapis\.com[^>]*>/g)].map((m) => m[0]);
    // One request for the screen, and the print-only one left on its own.
    expect(tags).toHaveLength(2);
    const print = tags.filter((t) => /media=['"]print['"]/.test(t));
    expect(print).toHaveLength(1);
    expect(print[0]).toContain('family=Lobster');
    const links = tags.filter((t) => !/media=['"]print['"]/.test(t)).map((t) => t.match(/href=['"]([^'"]*)['"]/)[1].replace(/&#038;|&amp;/g, '&'));
    expect(links).toHaveLength(1);
    const url = links[0];
    // The other family's two weights are both kept.
    expect(url).toContain('family=Roboto:wght@400;700');
    expect(url).toContain('family=Merriweather:wght@400;700');
    expect(url).toContain('family=Nunito+Sans:wght@400;700');
    expect(url).toContain('family=Square+Peg');
    expect(url).toContain('display=swap');
    expect(url).not.toMatch(/100|300|900|italic|ital/);
    expect(url).not.toContain('Lobster');
    // In the alphabetical order Google asks for.
    expect(url.indexOf('Merriweather')).toBeLessThan(url.indexOf('Nunito'));
    expect(url.indexOf('Nunito')).toBeLessThan(url.indexOf('Square'));
  });

  test('the icon font is shown with a fallback while it loads (font-display: swap), with its own file addresses kept', async ({ request }) => {
    const { body } = await get(request, '/?pagename=sl-t-plain');
    const style = body.match(/<style id='sl-t-themify-css'[^>]*>([\s\S]*?)<\/style>/);
    expect(style).not.toBeNull();
    expect(style[1]).toContain('font-display:swap');
    expect(style[1]).toMatch(/url\("http[^"]*\/wp-content\/mu-plugins\/sl-esf-test-assets\/fonts\/themify\.woff\?-fvbane"\)/);
    // The stylesheet is not also linked.
    expect(body).not.toMatch(/<link[^>]*sl-t-themify-css/);
  });

  test('the home page hero image is preloaded with high priority and never lazy-loaded', async ({ request }) => {
    const { body } = await get(request, '/?sl_t_front=1');
    const head = body.slice(0, body.indexOf('</head>'));
    expect(head).toMatch(/<link rel="preload" as="image" href="[^"]*home_background\.png" fetchpriority="high" media="\(min-width: 768px\)">/);
    expect(head).toMatch(/<link rel="preload" as="image" href="[^"]*home_background-mobile\.png" fetchpriority="high" media="\(max-width: 767px\)">/);
    // Found before any stylesheet is asked for.
    expect(head.indexOf('rel="preload"')).toBeLessThan(head.indexOf('rel=\'stylesheet\''));
    // The second section's image is not the hero.
    expect(head).not.toContain('second-section.png');

    const hero = body.match(/<img[^>]*home_background\.png[^>]*>/);
    expect(hero).not.toBeNull();
    expect(hero[0]).not.toContain('loading="lazy"');
    expect(hero[0]).toContain('fetchpriority="high"');
    // Another image on the page is left as it was.
    expect(body.match(/<img[^>]*other\.png[^>]*>/)[0]).toContain('loading="lazy"');
  });

  test('a hero made from the plugin\'s own hero block is preloaded from the same address the block prints', async ({ request }) => {
    const { body } = await get(request, '/?sl_t_front=block');
    const head = body.slice(0, body.indexOf('</head>'));
    const preload = head.match(/<link rel="preload" as="image" href="([^"]*)" fetchpriority="high">/);
    expect(preload).not.toBeNull();
    expect(preload[1]).toMatch(/\/assets\/images\/list-with-us\/hero\.jpg$/);
    expect(body).toContain('src="' + preload[1] + '"');
  });

  test('no hero preload on a page that is not the front page', async ({ request }) => {
    const { body } = await get(request, '/?pagename=sl-t-plain');
    expect(body).not.toContain('rel="preload" as="image"');
  });

  test('each speed-up switches off with its filter', async ({ request }) => {
    const { body } = await get(request, '/?pagename=sl-t-plain&sl_t_off=1');
    // Every block style loads again.
    expect(hasStyle(body, 'sl-t-sc-unused')).toBe(true);
    expect(hasStyle(body, 'sl-t-spectra-unused')).toBe(true);
    // Google Fonts as asked for: two requests, all the weights.
    const links = [...body.matchAll(/<link[^>]*rel=['"]stylesheet['"][^>]*href=['"][^'"]*fonts\.googleapis\.com[^'"]*['"][^>]*>/g)];
    expect(links).toHaveLength(5);
    expect(body).toContain('Merriweather:100,100italic');
    // The icon font's file is linked as it was.
    expect(body).toMatch(/<link[^>]*sl-t-themify-css/);
    const front = await get(request, '/?sl_t_front=1&sl_t_off=1');
    expect(front.body).not.toContain('rel="preload" as="image"');
    expect(front.body.match(/<img[^>]*home_background\.png[^>]*>/)[0]).toContain('loading="lazy"');
  });

  test('every drop-down in the search form has a label', async ({ request }) => {
    const { body } = await get(request, '/?pagename=sl-t-selects');
    const selects = [...body.matchAll(/<select[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(selects).toEqual(['sl-t-guests', 'sl-t-units']);
    for (const id of selects) {
      expect(body).toMatch(new RegExp(`<label[^>]*for="${id}"[^>]*>[^<]+</label>`));
    }
    expect(body).toMatch(/<option value="2"\s+selected='selected'>/);
  });
});
