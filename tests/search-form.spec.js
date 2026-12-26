// The search form block (no Elementor).
//
// The test site has no Elementor and no Hiraste properties, so each run adds a small set-up plugin of its own
// (the "property" post type, "destinations", "collections" and "amenities" taxonomies with a few terms, and two
// pages holding the block) and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-search-form-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	foreach ( [ 'destinations', 'collections', 'amenities' ] as $tax ) {
		register_taxonomy( $tax, 'property', [ 'public' => true, 'label' => ucfirst( $tax ) ] );
	}

	if ( isset( $_GET['sl_esf_sf_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => 'page', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_sf_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( [ 'destinations' => [ 'Formshire', 'Formland' ], 'collections' => [ 'Formcoast', 'Formpeak' ], 'amenities' => [ 'Formpool', 'Formsauna' ] ] as $tax => $names ) {
			foreach ( $names as $name ) {
				$term = get_term_by( 'name', $name, $tax );
				if ( $term && get_term_meta( $term->term_id, '_sl_esf_sf_fixture', true ) ) {
					wp_delete_term( $term->term_id, $tax );
				}
			}
		}
		delete_option( 'sl_esf_sf_set_up_done' );
		exit( 'cleaned' );
	}

	if ( 'v1' === get_option( 'sl_esf_sf_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_sf_set_up_done', 'v1' );
	foreach ( [ 'destinations' => [ 'Formshire', 'Formland' ], 'collections' => [ 'Formcoast', 'Formpeak' ], 'amenities' => [ 'Formpool', 'Formsauna' ] ] as $tax => $names ) {
		foreach ( $names as $name ) {
			$made = wp_insert_term( $name, $tax );
			if ( ! is_wp_error( $made ) ) {
				add_term_meta( $made['term_id'], '_sl_esf_sf_fixture', '1', true );
			}
		}
	}
	$make = function ( $slug, $content ) {
		wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => $slug, 'post_name' => $slug, 'post_content' => $content, 'meta_input' => [ '_sl_esf_sf_fixture' => '1' ] ] );
	};
	$make( 'sl-sf-default', '<!-- wp:hiraste/search-form /-->' );
	$make( 'sl-sf-custom', '<!-- wp:hiraste/search-form {"maxUnits":4,"buttonLabel":"Find"} /-->' );
}, 20 );
`;

async function names(locator) {
  return locator.evaluateAll((els) => els.map((e) => e.parentElement.textContent.trim()));
}

test.describe.serial('Search form block', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the pages and terms.
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_sf_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('search form block draws the same form as the widget', async ({ page }) => {
    await page.goto('/?pagename=sl-sf-default');
    const form = page.locator('form.sl-esf__form[method="get" i]');
    await expect(form).toHaveCount(1);
    await expect(form.locator('input[name="s"]')).toHaveAttribute('placeholder', 'Where would you like to go?');
    await expect(form.locator('input[name="post_type"][value="property"]')).toHaveCount(1);
    await expect(form.locator('select[name="guests"]')).toHaveCount(1);
    await expect(form.locator('select[name="units"] option')).toHaveCount(11);
    await expect(form.locator('input[name="unit_boxes"]')).toHaveCount(1);
    await expect(form.locator('button[type="submit"]')).toHaveText('SEARCH');
    expect(await names(form.locator('input[name="destinations[]"]'))).toEqual(expect.arrayContaining(['Formland', 'Formshire']));
    expect(await names(form.locator('input[name="collections[]"]'))).toEqual(expect.arrayContaining(['Formpeak', 'Formcoast']));
    expect(await names(form.locator('input[name="amenities[]"]'))).toEqual(expect.arrayContaining(['Formpool', 'Formsauna']));
  });

  test('search form block works without Elementor', async ({ page }) => {
    await page.goto('/?pagename=sl-sf-default');
    expect(await page.locator('script[src*="sl-esf.js"]').count()).toBe(1);
    expect(await page.locator('link[href*="sl-esf.css"]').count()).toBeGreaterThan(0);
    const root = page.locator('.sl-esf');

    await root.locator('input[name="s"]').pressSequentially('For');
    const list = page.locator('[data-sl-esf-suggest]');
    await expect(list).toBeVisible();
    await expect(list).toContainText('Formshire');

    await page.locator('.sl-esf__advanced-toggle').click();
    await expect(page.locator('[data-sl-esf-unit]')).toHaveCount(0);
    await page.locator('[data-sl-esf-add-unit]').click();
    await expect(page.locator('[data-sl-esf-unit]')).toHaveCount(1);

    await root.locator('input[name="s"]').fill('Formsh');
    await Promise.all([page.waitForURL(/[?&]s=Formsh/), root.locator('button[type="submit"]').click()]);
    expect(page.url()).toContain('post_type=property');
  });

  test('suggestions work for a signed-out visitor', async ({ request }) => {
    const response = await request.get('/?rest_route=/sl-esf/v1/suggest&q=For', { headers: { cookie: '' } });
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.destinations.map((d) => d.name)).toContain('Formshire');
  });

  test('block attributes change the form', async ({ page }) => {
    await page.goto('/?pagename=sl-sf-custom');
    await expect(page.locator('.sl-esf select[name="units"] option')).toHaveCount(5);
    await expect(page.locator('.sl-esf button[type="submit"]')).toHaveText('Find');
    const body = await page.content();
    expect(body).not.toMatch(PHP_ERROR);
  });
});
