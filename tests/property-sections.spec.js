// The property section blocks (no Elementor): amenities.
//
// The test site has no Elementor and no Hiraste properties, so each run adds a small set-up plugin of its own
// (the "property" post type, an "amenities" taxonomy with a few terms, one picture and some properties holding the
// block) and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-property-sections-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	register_taxonomy( 'amenities', 'property', [ 'public' => true, 'label' => 'Amenities' ] );

	$names = [ 'Secpool', 'secbarn', 'Secsauna', 'Secgarden', 'Secnone' ];

	if ( isset( $_GET['sl_esf_ps_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_ps_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( $names as $name ) {
			$term = get_term_by( 'name', $name, 'amenities' );
			if ( $term && get_term_meta( $term->term_id, '_sl_esf_ps_fixture', true ) ) {
				wp_delete_term( $term->term_id, 'amenities' );
			}
		}
		delete_option( 'sl_esf_ps_set_up_done' );
		exit( 'cleaned' );
	}

	if ( 'v1' === get_option( 'sl_esf_ps_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_ps_set_up_done', 'v1' );

	$picture = wp_insert_attachment( [ 'post_title' => 'Sec picture', 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/sec-picture.png' ) ] );
	update_post_meta( $picture, '_wp_attached_file', 'sec-picture.png' );
	update_post_meta( $picture, '_sl_esf_ps_fixture', '1' );

	$ids = [];
	foreach ( $names as $name ) {
		$made = wp_insert_term( $name, 'amenities' );
		if ( is_wp_error( $made ) ) {
			continue;
		}
		$ids[ $name ] = $made['term_id'];
		add_term_meta( $made['term_id'], '_sl_esf_ps_fixture', '1', true );
		if ( 'Secnone' !== $name ) {
			add_term_meta( $made['term_id'], 'featured_image', (string) $picture, true );
		}
	}
	$make = function ( $slug, $content, $terms ) {
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => $slug, 'post_name' => $slug, 'post_content' => $content, 'meta_input' => [ '_sl_esf_ps_fixture' => '1' ] ] );
		if ( $terms ) {
			wp_set_object_terms( $id, $terms, 'amenities' );
		}
	};
	$all = [ 'Secpool', 'secbarn', 'Secsauna', 'Secgarden' ];
	$make( 'sl-ps-all', '<!-- wp:hiraste/property-amenities /-->', $all );
	$make( 'sl-ps-limit', '<!-- wp:hiraste/property-amenities {"limit":2,"columns":2,"moreLink":"#amenities","moreLabel":"see all"} /-->', $all );
	$make( 'sl-ps-none', '<!-- wp:hiraste/property-amenities /-->', [] );
	$make( 'sl-ps-nopic', '<!-- wp:hiraste/property-amenities /-->', [ 'Secnone', 'Secpool' ] );
}, 20 );
`;

test.describe.serial('Property section blocks', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the terms, picture and properties.
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_ps_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('amenities lists every term by name with its picture', async ({ page }) => {
    await page.goto('/?property=sl-ps-all');
    const items = page.locator('.sl-esf-amenities__item');
    await expect(items).toHaveCount(4);
    // Sorted by name, ignoring case.
    expect(await items.locator('.sl-esf-amenities__name').allTextContents()).toEqual(['secbarn', 'Secgarden', 'Secpool', 'Secsauna']);
    const images = page.locator('.sl-esf-amenities__item img');
    await expect(images).toHaveCount(4);
    await expect(images.first()).toHaveAttribute('alt', '');
    await expect(images.first()).toHaveAttribute('src', /sec-picture\.png/);
    // No "see more" link when nothing is hidden.
    await expect(page.locator('.sl-esf-amenities__more')).toHaveCount(0);
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  test('limit shows the first N and a see more link to the anchor', async ({ page }) => {
    await page.goto('/?property=sl-ps-limit');
    await expect(page.locator('.sl-esf-amenities__item')).toHaveCount(2);
    expect(await page.locator('.sl-esf-amenities__name').allTextContents()).toEqual(['secbarn', 'Secgarden']);
    const more = page.locator('.sl-esf-amenities__more a');
    await expect(more).toHaveText('see all');
    await expect(more).toHaveAttribute('href', '#amenities');
    await expect(page.locator('.sl-esf-amenities')).toHaveAttribute('style', /--sl-esf-amenities-columns:2/);
  });

  test('a property with no amenities draws nothing', async ({ page }) => {
    await page.goto('/?property=sl-ps-none');
    await expect(page.locator('.sl-esf-amenities')).toHaveCount(0);
  });

  test('an amenity with no picture still shows its name', async ({ page }) => {
    await page.goto('/?property=sl-ps-nopic');
    const items = page.locator('.sl-esf-amenities__item');
    await expect(items).toHaveCount(2);
    const bare = items.filter({ hasText: 'Secnone' });
    await expect(bare).toHaveCount(1);
    await expect(bare.locator('img')).toHaveCount(0);
    await expect(items.filter({ hasText: 'Secpool' }).locator('img')).toHaveCount(1);
  });
});
