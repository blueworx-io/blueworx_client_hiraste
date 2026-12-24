// The "People Also Like" card and carousel: name, tagline, units, guests and bedrooms, and More info, as live shows them.
//
// Like tests/result-card.spec.js, each run adds a small set-up plugin of its own and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-related-card-set-up.php');
const PAGE = '/property/rlc-main/';

const SET_UP = `<?php
// The automatic related list is switched on for this test only.
add_filter( 'sl_esf_builtin_template_on', function ( $on, $key ) { return 'related' === $key ? true : $on; }, 10, 2 );
add_filter( 'the_content', function ( $content ) {
	return is_singular( 'property' ) && isset( $_GET['sl_esf_rl_shortcode'] ) ? $content . '[hiraste_related_properties count="2"]' : $content;
}, 5 );
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	register_taxonomy( 'destinations', 'property', [ 'public' => true, 'label' => 'Destinations' ] );

	if ( isset( $_GET['sl_esf_rl_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_rl_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( get_terms( [ 'taxonomy' => 'destinations', 'hide_empty' => false, 'name__like' => 'Rlcplace' ] ) as $term ) {
			wp_delete_term( $term->term_id, 'destinations' );
		}
		delete_option( 'sl_esf_rl_set_up_done' );
		flush_rewrite_rules();
		exit( 'cleaned' );
	}

	if ( 'v1' === get_option( 'sl_esf_rl_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_rl_set_up_done', 'v1' );

	$photo = wp_insert_attachment( [ 'post_title' => 'Rl photo', 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/rl-photo.png' ) ] );
	update_post_meta( $photo, '_wp_attached_file', 'rl-photo.png' );
	update_post_meta( $photo, '_sl_esf_rl_fixture', '1' );

	$property = function ( $slug, $title, $meta ) use ( $photo ) {
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => $title, 'post_name' => $slug, 'meta_input' => array_merge( [ '_sl_esf_rl_fixture' => '1' ], $meta ) ] );
		set_post_thumbnail( $id, $photo );
		wp_set_object_terms( $id, [ 'Rlcplace' ], 'destinations' );
		return $id;
	};
	$property( 'rlc-main', 'Rlc Main', [] );
	// Eight others (the newest come first), so the list has more than it may show.
	foreach ( range( 3, 8 ) as $n ) {
		$property( 'rlc-extra-' . $n, 'Rlc Extra ' . $n, [ 'total_units' => (string) $n ] );
	}
	$property( 'rlc-full', 'Rlc Full', [ 'tagline' => 'Rlctag full words', 'total_units' => '12', 'total_guests' => '40', 'total_bedrooms' => '18', 'pricing_overview' => 'GBP 999 Rlcprice', 'location' => 'Rlcshire', 'google_map_link' => 'https://maps.example.com/rlc' ] );
	$property( 'rlc-part', 'Rlc Part', [ 'tagline' => 'Rlctag part words', 'total_guests' => '8' ] );
	flush_rewrite_rules();
}, 20 );
`;

const cards = (page) => page.locator('.sl-esf-related .sl-esf-related-card');
const named = (page, title) => cards(page).filter({ has: page.locator('.sl-esf-related-card__title a', { hasText: new RegExp('^' + title + '$') }) });

test.describe.serial('People Also Like card', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_rl_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('a full card shows name, tagline, three labelled facts and More info', async ({ page }) => {
    await page.goto(PAGE, { timeout: 90_000 });
    const full = named(page, 'Rlc Full');
    await expect(full).toHaveCount(1);
    expect(await full.evaluate((el) => el.outerHTML)).not.toMatch(PHP_ERROR);
    await expect(full.locator('h3.sl-esf-related-card__title a')).toHaveAttribute('href', /\/property\/rlc-full\/$/);
    await expect(full.locator('.sl-esf-related-card__tagline')).toHaveText('Rlctag full words');
    const facts = full.locator('.sl-esf-related-card__fact');
    await expect(facts).toHaveCount(3);
    for (const [i, [label, value]] of [['Units', '12'], ['Guests', '40'], ['Bedrooms', '18']].entries()) {
      await expect(facts.nth(i).locator('.sl-esf-related-card__fact-label')).toHaveText(label);
      await expect(facts.nth(i).locator('.sl-esf-related-card__fact-value')).toHaveText(value);
      await expect(facts.nth(i).locator('svg')).toHaveAttribute('aria-hidden', 'true');
    }
    const more = full.locator('a.sl-esf-related-card__more');
    await expect(more).toHaveText('More info');
    await expect(more).toHaveAttribute('href', /\/property\/rlc-full\/$/);
    // Not on this card: price, location, map link, heart.
    for (const sel of ['.sl-esf-card__price', '.sl-esf-card__place', '.sl-esf-card__map', '.sl-esf-card__favourite']) {
      await expect(full.locator(sel)).toHaveCount(0);
    }
    await expect(full).not.toContainText('Rlcprice');
  });

  test('a fact with no value is left out', async ({ page }) => {
    await page.goto(PAGE, { timeout: 90_000 });
    const part = named(page, 'Rlc Part');
    await expect(part.locator('.sl-esf-related-card__fact')).toHaveCount(1);
    await expect(part.locator('.sl-esf-related-card__fact-label')).toHaveText('Guests');
    const extra = named(page, 'Rlc Extra 8');
    await expect(extra.locator('.sl-esf-related-card__tagline')).toHaveCount(0);
    await expect(extra.locator('.sl-esf-related-card__fact-label')).toHaveText(['Units']);
  });

  test('the property page shows at most six cards, in a carousel with arrows and no autoplay', async ({ page }) => {
    await page.goto(PAGE, { timeout: 90_000 });
    expect(await page.content()).not.toMatch(PHP_ERROR);
    await expect(cards(page)).toHaveCount(6);
    const carousel = page.locator('.sl-esf-related [data-sl-esf-carousel]');
    await expect(carousel).toHaveCount(1);
    await expect(carousel).toHaveAttribute('data-sl-esf-carousel-autoplay', '0');
    await expect(carousel.locator('.sl-esf-related-carousel__arrow')).toHaveCount(2);
    await expect(page.locator('.sl-esf-related .sl-esf-results__grid')).toHaveCount(0);
    expect(await page.locator('.sl-esf-related-card__title a', { hasText: 'Rlc Main' }).count()).toBe(0);
  });

  test('the carousel is styled and slides, with the single page switch off', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(PAGE, { timeout: 90_000 });
    await expect(page.locator('.sl-esf-related [data-sl-esf-carousel]')).toHaveAttribute('data-sl-esf-carousel-ready', '1');
    const slides = page.locator('.sl-esf-related .sl-esf-related-carousel__slide');
    const a = await slides.nth(0).boundingBox();
    const b = await slides.nth(1).boundingBox();
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(b.x).toBeGreaterThan(a.x + 50);
    const track = page.locator('.sl-esf-related .sl-esf-related-carousel__track');
    const before = await slides.nth(0).boundingBox();
    await page.locator('.sl-esf-related .sl-esf-related-carousel__arrow--next').click();
    await expect.poll(async () => (await slides.nth(0).boundingBox()).x, { timeout: 5000 }).toBeLessThan(before.x - 50);
    expect(await track.evaluate((el) => getComputedStyle(el).display)).toBe('flex');
  });

  test('the shortcode keeps its count and draws the same card in a grid', async ({ page }) => {
    await page.goto(PAGE + '?sl_esf_rl_shortcode=1', { timeout: 90_000 });
    expect(await page.content()).not.toMatch(PHP_ERROR);
    await expect(page.locator('.sl-esf-related')).toHaveCount(1);
    await expect(cards(page)).toHaveCount(2);
    await expect(page.locator('.sl-esf-related .sl-esf-results__grid')).toHaveCount(1);
    await expect(page.locator('.sl-esf-related [data-sl-esf-carousel]')).toHaveCount(0);
  });
});
