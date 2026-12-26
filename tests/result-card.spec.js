// The result card (results grid, favourites list): price, place, amenities, map link and the actions, as live shows them.
//
// Like tests/unit-dialog.spec.js, each run adds a small set-up plugin of its own and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-result-card-set-up.php');
const SEARCH = '/?s=Rcx&post_type=property&shuffle=5';

const SET_UP = `<?php
// The built-in search results page is switched on for this test only.
add_filter( 'sl_esf_builtin_template_on', function ( $on, $key ) { return 'search' === $key ? true : $on; }, 10, 2 );
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	register_post_type( 'unit', [ 'public' => true, 'label' => 'Units' ] );
	register_taxonomy( 'destinations', 'property', [ 'public' => true, 'label' => 'Destinations' ] );
	register_taxonomy( 'amenities', [ 'property', 'unit' ], [ 'public' => true, 'label' => 'Amenities' ] );

	if ( isset( $_GET['sl_esf_rc_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_rc_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( get_terms( [ 'taxonomy' => 'amenities', 'hide_empty' => false, 'name__like' => 'Rcxa' ] ) as $term ) {
			wp_delete_term( $term->term_id, 'amenities' );
		}
		delete_option( 'sl_esf_rc_set_up_done' );
		exit( 'cleaned' );
	}

	if ( 'v1' === get_option( 'sl_esf_rc_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_rc_set_up_done', 'v1' );

	$picture = function ( $file ) {
		$id = wp_insert_attachment( [ 'post_title' => 'Rc ' . $file, 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/' . $file ) ] );
		update_post_meta( $id, '_wp_attached_file', $file );
		update_post_meta( $id, '_sl_esf_rc_fixture', '1' );
		return (string) $id;
	};
	$photo = $picture( 'rc-photo.png' );
	$icon  = $picture( 'rc-icon.png' );

	$amenity = function ( $name, $with_icon ) use ( $icon ) {
		$made = wp_insert_term( $name, 'amenities' );
		if ( ! is_wp_error( $made ) && $with_icon ) {
			add_term_meta( $made['term_id'], 'featured_image', $icon, true );
		}
	};
	foreach ( range( 1, 10 ) as $n ) {
		$amenity( sprintf( 'Rcxa%02d', $n ), 1 === $n );
	}

	$property = function ( $slug, $title, $meta, $amenities, $thumb ) use ( $photo ) {
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => $title, 'post_name' => $slug, 'meta_input' => array_merge( [ '_sl_esf_rc_fixture' => '1' ], $meta ) ] );
		if ( $thumb ) {
			set_post_thumbnail( $id, $photo );
		}
		if ( $amenities ) {
			wp_set_object_terms( $id, $amenities, 'amenities' );
		}
		return $id;
	};
	$property( 'rcx-full', 'Rcx Full', [
		'pricing_overview' => 'GBP 683 per unit per week',
		'location'         => 'Rcxshire',
		'google_map_link'  => 'https://maps.example.com/rcx-full',
		'_sl_esf_map_lat'  => '51.5',
		'_sl_esf_map_lng'  => '-0.12',
	], [ 'Rcxa03', 'Rcxa01', 'Rcxa02' ], true );
	$property( 'rcx-many', 'Rcx Many', [], array_map( function ( $n ) { return sprintf( 'Rcxa%02d', $n ); }, range( 10, 1 ) ), true );
	$property( 'rcx-bare', 'Rcx Bare', [], [], false );
	$property( 'rcx-computed', 'Rcx Computed', [ '_sl_esf_map_lat' => '51.5', '_sl_esf_map_lng' => '-0.12' ], [], true );
}, 20 );
`;

const card = (page, title) => page.locator('article.sl-esf-card', { has: page.locator('.sl-esf-card__title a', { hasText: new RegExp('^' + title + '$') }) });

test.describe.serial('Result card', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_rc_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('a full card has all eight parts, in order', async ({ page }) => {
    await page.goto(SEARCH, { timeout: 90_000 });
    const full = card(page, 'Rcx Full');
    await expect(full).toHaveCount(1);
    const html = await full.evaluate((el) => el.outerHTML);
    expect(html).not.toMatch(PHP_ERROR);
    const at = (needle) => html.indexOf(needle);
    const order = [
      at('sl-esf-card__media'),
      at('<h3 class="sl-esf-card__title"'),
      at('sl-esf-card__price'),
      at('sl-esf-card__place'),
      at('sl-esf-card__amenities'),
      at('sl-esf-card__rule'),
      at('sl-esf-card__map'),
      at('sl-esf-card__view'),
    ];
    expect(order.every((n) => n > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    await expect(full.locator('.sl-esf-card__price')).toHaveText('GBP 683 per unit per week');
    await expect(full.locator('.sl-esf-card__place')).toHaveText('Rcxshire');
    expect(await full.locator('.sl-esf-amenities__name').allTextContents()).toEqual(['Rcxa01', 'Rcxa02', 'Rcxa03']);
    await expect(full.locator('.sl-esf-amenities__image')).toHaveCount(1);
    await expect(full.locator('.sl-esf-amenities__image')).toHaveAttribute('alt', '');
    // The old sleeps and bedrooms line is gone.
    await expect(full.locator('.sl-esf-card__facts')).toHaveCount(0);
    await expect(full.locator('.sl-esf-card__map svg')).toHaveAttribute('aria-hidden', 'true');
    await expect(full.locator('.sl-esf-card__map')).toHaveAttribute('target', '_blank');
    await expect(full.locator('.sl-esf-card__map')).toHaveAttribute('rel', /noopener/);
    await expect(full.locator('.sl-esf-card__view')).toHaveText('View property');
  });

  test('a property with ten amenities shows eight', async ({ page }) => {
    await page.goto(SEARCH, { timeout: 90_000 });
    const names = await card(page, 'Rcx Many').locator('.sl-esf-amenities__name').allTextContents();
    expect(names).toEqual(['Rcxa01', 'Rcxa02', 'Rcxa03', 'Rcxa04', 'Rcxa05', 'Rcxa06', 'Rcxa07', 'Rcxa08']);
  });

  test('a bare property shows only the photo, name, View property and heart', async ({ page }) => {
    await page.goto(SEARCH, { timeout: 90_000 });
    const bare = card(page, 'Rcx Bare');
    await expect(bare.locator('.sl-esf-card__image--empty')).toHaveCount(1);
    await expect(bare.locator('.sl-esf-card__view')).toHaveCount(1);
    await expect(bare.locator('.sl-esf-card__favourite')).toHaveCount(1);
    for (const sel of ['.sl-esf-card__price', '.sl-esf-card__place', '.sl-esf-card__amenities', '.sl-esf-card__rule', '.sl-esf-card__map', '.sl-esf-amenities']) {
      await expect(bare.locator(sel)).toHaveCount(0);
    }
  });

  test('the map link prefers the property field, then the computed directions', async ({ page }) => {
    await page.goto(SEARCH, { timeout: 90_000 });
    await expect(card(page, 'Rcx Full').locator('.sl-esf-card__map')).toHaveAttribute('href', 'https://maps.example.com/rcx-full');
    await expect(card(page, 'Rcx Computed').locator('.sl-esf-card__map')).toHaveAttribute('href', /google\.com\/maps\/dir\/.*destination=51\.5(,|%2C)-0\.12/);
  });

  test('on a phone the heart sits on the photo and the card is stacked', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(SEARCH, { timeout: 90_000 });
    const full = card(page, 'Rcx Full');
    // Drawn once, in the actions row after View property; on a phone it is placed against the card, over the photo.
    await expect(full.locator('.sl-esf-card__actions > .sl-esf-card__view + .sl-esf-card__favourite')).toHaveCount(1);
    await expect(full.locator('.sl-esf-card__favourite')).toHaveCount(1);
    expect(await full.locator('.sl-esf-card__favourite').evaluate((el) => getComputedStyle(el).position)).toBe('absolute');
    await expect(full.locator('.sl-esf-card__favourite button')).toHaveAttribute('aria-label', 'Toggle favourite: Rcx Full');
    const media = await full.locator('.sl-esf-card__media').boundingBox();
    const heart = await full.locator('.sl-esf-card__favourite').boundingBox();
    expect(heart.x).toBeGreaterThanOrEqual(media.x);
    expect(heart.y).toBeGreaterThanOrEqual(media.y);
    expect(heart.x + heart.width).toBeLessThanOrEqual(media.x + media.width + 0.5);
    expect(heart.y + heart.height).toBeLessThanOrEqual(media.y + media.height + 0.5);
    const body = await full.locator('.sl-esf-card__body').boundingBox();
    expect(body.y).toBeGreaterThanOrEqual(media.y + media.height - 1);
  });

  for (const width of [1440, 900, 390]) {
    test(`results come one card per row at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(SEARCH, { timeout: 90_000 });
      const a = await card(page, 'Rcx Full').boundingBox();
      const b = await card(page, 'Rcx Many').boundingBox();
      expect(Math.abs(a.x - b.x)).toBeLessThan(2);
      expect(Math.abs(a.y - b.y)).toBeGreaterThan(50);
    });
  }

  test('on a wide screen the photo is beside the details and the heart is in the actions row', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SEARCH, { timeout: 90_000 });
    const full = card(page, 'Rcx Full');
    const media = await full.locator('.sl-esf-card__media').boundingBox();
    const body = await full.locator('.sl-esf-card__body').boundingBox();
    expect(body.x).toBeGreaterThanOrEqual(media.x + media.width - 1);
    const view = await full.locator('.sl-esf-card__view').boundingBox();
    const heart = await full.locator('.sl-esf-card__favourite').boundingBox();
    expect(heart.x).toBeGreaterThan(view.x);
    expect(heart.x).toBeGreaterThanOrEqual(body.x);
    // As live: the heart sits just after the button (20px), level with it.
    expect(Math.round(heart.x - (view.x + view.width))).toBe(20);
    expect(Math.abs((heart.y + heart.height / 2) - (view.y + view.height / 2))).toBeLessThan(2);
  });

  test('on a wide screen the card is drawn as live: half photo, details left-aligned, orange name and button', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(SEARCH, { timeout: 90_000 });
    const full = card(page, 'Rcx Full');
    const box = await full.boundingBox();
    const media = await full.locator('.sl-esf-card__media').boundingBox();
    const body = await full.locator('.sl-esf-card__body').boundingBox();
    // The photo takes half the card (less half the 20px gap) and is at least 600px tall.
    expect(Math.abs(media.width - (box.width - 2 - 20) / 2)).toBeLessThan(1);
    expect(media.height).toBeGreaterThanOrEqual(600);
    expect(Math.round(body.x - (media.x + media.width))).toBe(20);
    // Name, place and the button all start at the left edge of the details.
    for (const sel of ['.sl-esf-card__title', '.sl-esf-card__place', '.sl-esf-card__view', '.sl-esf-card__map']) {
      expect(Math.abs((await full.locator(sel).boundingBox()).x - body.x), sel).toBeLessThan(1);
    }
    const title = await full.locator('.sl-esf-card__title').evaluate((el) => { const c = getComputedStyle(el); return [c.textTransform, c.color, c.fontSize]; });
    expect(title).toEqual(['uppercase', 'rgb(231, 163, 73)', '25px']);
    const view = await full.locator('.sl-esf-card__view').evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.color, c.paddingTop, c.paddingLeft]; });
    expect(view).toEqual(['rgb(231, 163, 73)', 'rgb(37, 90, 107)', '16px', '32px']);
  });
});
