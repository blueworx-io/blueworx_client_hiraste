// The unit details dialog (no Elementor): opens from a unit card, loads the details from a public route.
//
// Like tests/property-sections.spec.js, each run adds a small set-up plugin of its own and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-unit-dialog-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'rewrite' => [ 'slug' => 'property' ] ] );
	register_taxonomy( 'amenities', [ 'property', 'unit' ], [ 'public' => true, 'label' => 'Amenities' ] );
	foreach ( [ 'unit', 'review' ] as $type ) {
		if ( ! post_type_exists( $type ) ) {
			register_post_type( $type, [ 'public' => true, 'label' => $type, 'supports' => [ 'title', 'thumbnail' ], 'taxonomies' => [ 'amenities' ] ] );
		}
	}
	register_taxonomy_for_object_type( 'amenities', 'unit' );

	if ( isset( $_GET['sl_esf_ud_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_ud_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( [ 'Udzebra', 'Udapple' ] as $name ) {
			$term = get_term_by( 'name', $name, 'amenities' );
			if ( $term && get_term_meta( $term->term_id, '_sl_esf_ud_fixture', true ) ) {
				wp_delete_term( $term->term_id, 'amenities' );
			}
		}
		delete_option( 'sl_esf_ud_set_up_done' );
		exit( 'cleaned' );
	}

	if ( isset( $_GET['sl_esf_ud_ids'] ) ) {
		$out = [];
		foreach ( get_posts( [ 'post_type' => [ 'unit', 'property' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_ud_fixture', 'meta_value' => '1' ] ) as $p ) {
			$out[ $p->post_name ] = $p->ID;
		}
		wp_send_json( $out );
	}

	if ( 'v1' === get_option( 'sl_esf_ud_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_ud_set_up_done', 'v1' );

	$picture = function ( $file ) {
		$id = wp_insert_attachment( [ 'post_title' => 'Ud ' . $file, 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/' . $file ) ] );
		update_post_meta( $id, '_wp_attached_file', $file );
		update_post_meta( $id, '_sl_esf_ud_fixture', '1' );
		return (string) $id;
	};
	$p1 = $picture( 'ud-one.png' );
	$p2 = $picture( 'ud-two.png' );
	foreach ( [ 'Udzebra', 'Udapple' ] as $name ) {
		$made = wp_insert_term( $name, 'amenities' );
		if ( ! is_wp_error( $made ) ) {
			add_term_meta( $made['term_id'], '_sl_esf_ud_fixture', '1', true );
		}
	}

	$unit = function ( $slug, $title, $status, $extra ) use ( $p1 ) {
		$id = wp_insert_post( [ 'post_type' => 'unit', 'post_status' => $status, 'post_title' => $title, 'post_name' => $slug, 'meta_input' => array_merge( [ '_sl_esf_ud_fixture' => '1' ], $extra ) ] );
		set_post_thumbnail( $id, $p1 );
		return $id;
	};
	$full = $unit( 'ud-full', 'Udunit Full', 'publish', [
		'total_guests' => '4', 'total_bedrooms' => '2', 'total_bathrooms' => '1',
		'unit_gallery' => [ $p1, $p2 ],
		'unit_description' => "First paragraph\\n\\nSecond <strong>bold</strong> paragraph\\n\\n<ul><li>Udlist item</li></ul>",
	] );
	wp_set_object_terms( $full, [ 'Udzebra', 'Udapple' ], 'amenities' );
	$second = $unit( 'ud-second', 'Udunit Second', 'publish', [ 'total_guests' => '2' ] );
	$unit( 'ud-draft', 'Udunit Draft', 'draft', [] );

	$property = function ( $slug, $content, $units ) {
		wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => $slug, 'post_name' => $slug, 'post_content' => $content, 'meta_input' => [
			'_sl_esf_ud_fixture' => '1', 'property_has_units' => 'Yes', 'select_units' => array_map( 'strval', $units ),
		] ] );
	};
	$property( 'sl-ud-units', '<!-- wp:hiraste/property-units /-->', [ $full, $second ] );
	$property( 'sl-ud-none', '<p>No unit cards here</p>', [] );
}, 20 );
`;

let ids = {};

test.describe.serial('Unit details dialog', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
    ids = await (await request.get('/?sl_esf_ud_ids=1', { timeout: 60_000 })).json();
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_ud_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  const card = (page, title) => page.locator('.sl-esf-unit-card__open', { hasText: title });

  test('pressing a unit card opens its details', async ({ page }) => {
    await page.goto('/?property=sl-ud-units');
    const dialog = page.locator('dialog.sl-esf-unit-dialog');
    await expect(dialog).not.toHaveAttribute('open', '');
    await card(page, 'Udunit Full').click();
    await expect(dialog).toHaveAttribute('open', '');
    await expect(dialog.locator('h2')).toHaveText('Udunit Full');
    expect(await dialog.locator('.sl-esf-unit-card__fact').allTextContents()).toEqual(['Sleeps 4', '2 Bedrooms', '1 Bathrooms']);
    await expect(dialog.getByRole('heading', { name: 'Amenities' })).toBeVisible();
    expect(await dialog.locator('.sl-esf-unit-details__amenities li').allTextContents()).toEqual(['Udapple', 'Udzebra']);
    const pictures = dialog.locator('.sl-esf-unit-details__gallery img');
    await expect(pictures).toHaveCount(2);
    await expect(pictures.first()).toHaveAttribute('src', /ud-one\.png/);
    // Two columns: the second picture is beside the first.
    const [a, b] = [await pictures.nth(0).boundingBox(), await pictures.nth(1).boundingBox()];
    expect(Math.abs(a.y - b.y)).toBeLessThan(5);
    await expect(dialog.getByRole('heading', { name: 'Description' })).toBeVisible();
    // Named by its heading, and the page behind does not scroll.
    await expect(dialog).toHaveAttribute('aria-labelledby', /.+/);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).not.toHaveAttribute('open', '');
    // The browser fires the dialog's close event a moment after it closes, and the page unlocks then.
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
    // A unit with no gallery, description or amenities shows none of those headings.
    await card(page, 'Udunit Second').click();
    await expect(dialog.locator('h2')).toHaveText('Udunit Second');
    await expect(dialog.getByRole('heading', { name: 'Amenities' })).toHaveCount(0);
    await expect(dialog.getByRole('heading', { name: 'Description' })).toHaveCount(0);
    await expect(dialog.locator('.sl-esf-unit-details__gallery')).toHaveCount(0);
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  test('shows Loading… then a failure message when the details do not arrive', async ({ page }) => {
    await page.goto('/?property=sl-ud-units');
    const fail = async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.fulfill({ status: 500, body: '{}' }); };
    await page.route('**/sl-esf/v1/unit/**', fail);
    await page.route('**rest_route=*sl-esf*unit*', fail);
    await card(page, 'Udunit Full').click();
    await expect(page.locator('dialog.sl-esf-unit-dialog')).toContainText('Loading…');
    await expect(page.locator('dialog.sl-esf-unit-dialog')).toContainText('Sorry, this unit could not be loaded.');
  });

  test('keyboard: Enter opens, Escape closes, focus returns to the card', async ({ page }) => {
    await page.goto('/?property=sl-ud-units');
    const opener = card(page, 'Udunit Second');
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.locator('dialog.sl-esf-unit-dialog');
    await expect(dialog.locator('h2')).toHaveText('Udunit Second');
    await page.keyboard.press('Escape');
    await expect(dialog).not.toHaveAttribute('open', '');
    await expect(opener).toBeFocused();
    expect(new URL(page.url()).searchParams.has('unit_id')).toBe(false);
  });

  test('a click on the backdrop closes it, a click inside does not', async ({ page }) => {
    await page.goto('/?property=sl-ud-units');
    await card(page, 'Udunit Full').click();
    const dialog = page.locator('dialog.sl-esf-unit-dialog');
    await expect(dialog.locator('h2')).toHaveText('Udunit Full');
    await dialog.locator('h2').click();
    await expect(dialog).toHaveAttribute('open', '');
    await page.mouse.click(2, 2);
    await expect(dialog).not.toHaveAttribute('open', '');
    await expect(card(page, 'Udunit Full')).toBeFocused();
  });

  test('the address carries unit_id while open and loses it on close', async ({ page }) => {
    await page.goto('/?property=sl-ud-units');
    await card(page, 'Udunit Full').click();
    await expect(page.locator('dialog.sl-esf-unit-dialog h2')).toHaveText('Udunit Full');
    expect(new URL(page.url()).searchParams.get('unit_id')).toBe(String(ids['ud-full']));
    expect(new URL(page.url()).searchParams.get('property')).toBe('sl-ud-units');
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page).not.toHaveURL(/[?&]unit_id=/);
    expect(new URL(page.url()).searchParams.get('property')).toBe('sl-ud-units');
  });

  test('loading a page with unit_id opens that unit', async ({ page }) => {
    await page.goto('/?property=sl-ud-units&unit_id=' + ids['ud-second']);
    const dialog = page.locator('dialog.sl-esf-unit-dialog');
    await expect(dialog).toHaveAttribute('open', '');
    await expect(dialog.locator('h2')).toHaveText('Udunit Second');
    await page.keyboard.press('Escape');
    await expect(card(page, 'Udunit Second')).toBeFocused();
    // A unit that is not on this page opens nothing.
    await page.goto('/?property=sl-ud-units&unit_id=999999');
    await expect(page.locator('dialog.sl-esf-unit-dialog')).not.toHaveAttribute('open', '');
  });

  test('a draft or unknown unit id answers 404', async ({ request }) => {
    for (const id of [ids['ud-draft'], 999999, ids['sl-ud-units']]) {
      const res = await request.get('/?rest_route=/sl-esf/v1/unit/' + id);
      expect(res.status()).toBe(404);
    }
    expect((await request.get('/?rest_route=/sl-esf/v1/unit/' + ids['ud-full'])).status()).toBe(200);
  });

  test('the details route works with no cookie and no nonce', async ({ playwright }) => {
    const bare = await playwright.request.newContext({ baseURL: process.env.PLAYWRIGHT_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:8881' });
    const res = await bare.get('/?rest_route=/sl-esf/v1/unit/' + ids['ud-full']);
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.html).toContain('Udunit Full');
    await bare.dispose();
  });

  test('the dialog is only printed on pages with unit cards', async ({ page }) => {
    await page.goto('/?property=sl-ud-none');
    await expect(page.locator('dialog.sl-esf-unit-dialog')).toHaveCount(0);
    expect(await page.content()).not.toContain('sl-esf-unit-dialog.js');
    await page.goto('/?property=sl-ud-units');
    await expect(page.locator('dialog.sl-esf-unit-dialog')).toHaveCount(1);
    expect(await page.content()).toContain('sl-esf-unit-dialog.js');
  });

  test('unit description HTML from an editor shows as formatted text', async ({ page }) => {
    await page.goto('/?property=sl-ud-units');
    await card(page, 'Udunit Full').click();
    const description = page.locator('.sl-esf-unit-details__description');
    await expect(description.locator('p')).toHaveCount(2);
    await expect(description.locator('p').first()).toHaveText('First paragraph');
    await expect(description.locator('p strong')).toHaveText('bold');
    await expect(description.locator('li')).toHaveText('Udlist item');
    expect(await description.innerHTML()).not.toContain('&lt;strong');
  });
});
