// The picture behind the heading on the built-in listing and search pages.
//
// Like tests/unit-dialog.spec.js, each run adds a small set-up plugin of its own and takes it away again. The built-in
// switches are turned on by a filter on the request (?sl_esf_lh_on=1), so no saved option has to be put back.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-listing-header-set-up.php');
const SETTINGS = '/wp-admin/options-general.php?page=sl-esf-property-templates';

const SET_UP = `<?php
if ( isset( $_GET['sl_esf_lh_on'] ) ) {
	add_filter( 'sl_esf_builtin_template_on', function ( $on, $key ) { return in_array( $key, [ 'archive', 'search' ], true ) ? true : $on; }, 10, 2 );
}
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	foreach ( [ 'destinations', 'collections', 'amenities' ] as $tax ) {
		register_taxonomy( $tax, 'property', [ 'public' => true, 'label' => $tax ] );
	}

	if ( isset( $_GET['sl_esf_lh_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_lh_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( [ 'destinations', 'collections', 'amenities' ] as $tax ) {
			foreach ( get_terms( [ 'taxonomy' => $tax, 'hide_empty' => false, 'meta_key' => '_sl_esf_lh_fixture', 'meta_value' => '1' ] ) as $term ) {
				wp_delete_term( $term->term_id, $tax );
			}
		}
		delete_option( 'sl_esf_lh_set_up_done' );
		delete_option( 'sl_esf_listing_header_image' );
		exit( 'cleaned' );
	}

	if ( isset( $_GET['sl_esf_lh_ids'] ) ) {
		$out = [];
		foreach ( get_posts( [ 'post_type' => 'attachment', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_lh_fixture', 'meta_value' => '1' ] ) as $p ) {
			$out[ $p->post_name ] = $p->ID;
		}
		wp_send_json( $out );
	}

	// Lets a request pretend the default picture is set (or is not an attachment).
	if ( isset( $_GET['sl_esf_lh_default'] ) ) {
		$value = (int) $_GET['sl_esf_lh_default'];
		add_filter( 'pre_option_sl_esf_listing_header_image', function () use ( $value ) { return $value; } );
	}

	if ( 'v2' === get_option( 'sl_esf_lh_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_lh_set_up_done', 'v2' );

	$picture = function ( $slug, $file ) {
		$id = wp_insert_attachment( [ 'post_title' => $slug, 'post_name' => $slug, 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/' . $file ) ] );
		update_post_meta( $id, '_wp_attached_file', $file );
		update_post_meta( $id, '_sl_esf_lh_fixture', '1' );
		return $id;
	};
	$term_pic = $picture( 'lh-term-pic', 'lh-term.png' );
	$picture( 'lh-default-pic', 'lh-default.png' );

	$property = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => 'Lhvilla', 'post_name' => 'lh-villa', 'meta_input' => [ '_sl_esf_lh_fixture' => '1' ] ] );
	foreach ( [ [ 'destinations', 'lh-with', true ], [ 'collections', 'lh-without', false ], [ 'amenities', 'lh-icon', true ] ] as $row ) {
		$made = wp_insert_term( $row[1], $row[0], [ 'slug' => $row[1] ] );
		if ( ! is_wp_error( $made ) ) {
			add_term_meta( $made['term_id'], '_sl_esf_lh_fixture', '1', true );
			if ( $row[2] ) {
				add_term_meta( $made['term_id'], 'featured_image', (string) $term_pic, true );
			}
			wp_set_object_terms( $property, [ $row[1] ], $row[0], true );
		}
	}
}, 20 );
`;

let ids = {};

async function signIn(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/wp-login.php', { timeout: 60_000 });
  await page.fill('#user_login', ADMIN_USER);
  await page.fill('#user_pass', ADMIN_PASS);
  await page.click('#wp-submit');
  await page.waitForURL(/wp-admin/, { waitUntil: 'commit', timeout: 60_000 });
  return { context, page };
}

test.describe.serial('Listing page header picture', () => {
  test.setTimeout(90_000);
  let admin;

  test.beforeAll(async ({ browser, request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
    ids = await (await request.get('/?sl_esf_lh_ids=1', { timeout: 60_000 })).json();
    admin = await signIn(browser);
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_lh_cleanup=1', { timeout: 60_000 });
    await admin?.context.close();
    fs.rmSync(MU_FILE, { force: true });
  });

  const header = (page) => page.locator('header.sl-esf-page__header');

  test('a term with its own picture shows that picture behind the heading', async ({ page }) => {
    await page.goto('/?destinations=lh-with&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic']);
    await expect(header(page)).toHaveClass(/sl-esf-page__header--picture/);
    const image = header(page).locator('> img.sl-esf-page__header-image');
    await expect(image).toHaveAttribute('src', /lh-term\.png/);
    await expect(image).toHaveAttribute('alt', '');
    // First inside the header, before the heading.
    expect(await header(page).evaluate((el) => el.firstElementChild.tagName)).toBe('IMG');
    await expect(header(page).locator('h1')).toBeVisible();
    // Behind the heading, and the header is tall.
    const box = await header(page).boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(480);
    expect(await image.evaluate((el) => getComputedStyle(el).position)).toBe('absolute');
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  for (const width of [1920, 1280, 390]) {
    test(`the picture runs edge to edge at ${width}px with no sideways scroll`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/?s=Lhvilla&post_type=property&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic']);
      await expect(header(page)).toHaveClass(/sl-esf-page__header--picture/);
      const box = await header(page).boundingBox();
      const view = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
      expect(box.x).toBeLessThanOrEqual(0.5);
      expect(Math.abs(box.width - view.client)).toBeLessThan(1);
      expect(view.scroll).toBeLessThanOrEqual(view.client);
      // The heading stays in the content width.
      const title = await header(page).locator('h1').boundingBox();
      expect(title.width).toBeLessThanOrEqual(1392);
    });
  }

  test('a term with no picture shows the default picture', async ({ page }) => {
    await page.goto('/?collections=lh-without&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic']);
    await expect(header(page)).toHaveClass(/sl-esf-page__header--picture/);
    await expect(header(page).locator('> img.sl-esf-page__header-image')).toHaveAttribute('src', /lh-default\.png/);
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  test('an amenity page uses the default picture, not its icon', async ({ page }) => {
    await page.goto('/?amenities=lh-icon&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic']);
    await expect(header(page).locator('> img.sl-esf-page__header-image')).toHaveAttribute('src', /lh-default\.png/);
  });

  test('the property list and search results use the default picture', async ({ page }) => {
    for (const url of ['/?post_type=property', '/?s=Lhvilla&post_type=property']) {
      await page.goto(url + '&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic']);
      await expect(header(page), url).toHaveClass(/sl-esf-page__header--picture/);
      await expect(header(page).locator('> img.sl-esf-page__header-image'), url).toHaveAttribute('src', /lh-default\.png/);
    }
  });

  test('with no term picture and no default, the header is the plain heading', async ({ page }) => {
    for (const url of ['/?collections=lh-without', '/?post_type=property']) {
      await page.goto(url + '&sl_esf_lh_on=1');
      await expect(header(page), url).toBeVisible();
      await expect(header(page), url).not.toHaveClass(/sl-esf-page__header--picture/);
      await expect(header(page).locator('img'), url).toHaveCount(0);
    }
  });

  test('a default that is not a picture is ignored', async ({ page }) => {
    await page.goto('/?collections=lh-without&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic'].toString().replace(/\d+/, '99999999'));
    await expect(header(page)).not.toHaveClass(/sl-esf-page__header--picture/);
    await expect(header(page).locator('img')).toHaveCount(0);
  });

  for (const size of [{ width: 1440, height: 900, band: 550, title: 62 }, { width: 390, height: 800, band: 320, title: 42 }]) {
    test(`on a listing the picture holds only the name, and the words and count follow under it at ${size.width}px`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/?destinations=lh-with&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic']);
      const kids = await header(page).evaluate((el) => [...el.children].map((c) => c.tagName));
      expect(kids).toEqual(['IMG', 'H1']);
      const box = await header(page).boundingBox();
      expect(Math.round(box.height)).toBe(size.band);
      expect(await header(page).locator('h1').evaluate((el) => getComputedStyle(el).fontSize)).toBe(size.title + 'px');
      // The count comes after the picture, in orange (it used to be white, over the picture).
      const count = page.locator('.archive_count_h3').first();
      expect((await count.boundingBox()).y).toBeGreaterThan(box.y + box.height);
      expect(await count.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(231, 163, 73)');
      // An orange line runs from the picture down to the words.
      const line = await page.locator('.sl-esf-page__line--long').boundingBox();
      expect(Math.abs(line.y - (box.y + box.height))).toBeLessThan(1);
      expect(line.height).toBeGreaterThan(100);
    });
  }

  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 800 }]) {
    test(`the search form sits in a panel over the foot of the picture at ${size.width}px`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/?s=Lhvilla&post_type=property&sl_esf_lh_on=1&sl_esf_lh_default=' + ids['lh-default-pic']);
      await expect(header(page)).toHaveClass(/sl-esf-page__header--picture/);
      await expect(header(page).locator('.sl-esf-page__search')).toHaveCount(0);
      const pic = await header(page).boundingBox();
      const panel = await page.locator('.sl-esf-page__search').boundingBox();
      const client = await page.evaluate(() => document.documentElement.clientWidth);
      expect(panel.y).toBeLessThan(pic.y + pic.height);
      expect(panel.y + panel.height).toBeGreaterThan(pic.y + pic.height);
      expect(panel.x).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.width).toBeLessThanOrEqual(client + 0.5);
      // The panel is in front of the picture, not behind it.
      const hit = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.sl-esf-page__search'), [panel.x + panel.width / 2, panel.y + 10]);
      expect(hit).toBe(true);
      // The count is under the panel.
      expect((await page.locator('.archive_count_h3').first().boundingBox()).y).toBeGreaterThan(panel.y + panel.height);
      const field = page.locator('.sl-esf-page__search .sl-esf__input, .sl-esf-page__search .sl-esf__select').first();
      if (await field.count()) {
        expect(await field.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgb(255, 255, 255)');
      }
    });
  }

  test('the settings screen saves the default picture and shows a preview', async () => {
    const page = admin.page;
    await page.goto(SETTINGS);
    const field = page.locator('input[name="listing_header_image"]');
    await expect(field).toHaveValue('');
    await expect(page.locator('.sl-esf-header-image-preview img')).toHaveCount(0);
    await field.fill(String(ids['lh-default-pic']));
    await Promise.all([page.waitForURL(/updated=1/), page.click('.bw-savebar button[type="submit"]')]);
    await expect(page.locator('input[name="listing_header_image"]')).toHaveValue(String(ids['lh-default-pic']));
    await expect(page.locator('.sl-esf-header-image-preview img')).toHaveAttribute('src', /lh-default\.png/);
    await expect(page.getByText('Shown behind the heading on the properties list, search results, and any category with no picture of its own.')).toBeVisible();
    expect(await page.content()).not.toMatch(PHP_ERROR);
    // The saved picture now shows on a listing page.
    await page.goto('/?post_type=property&sl_esf_lh_on=1');
    await expect(header(page).locator('> img.sl-esf-page__header-image')).toHaveAttribute('src', /lh-default\.png/);
    // Clearing it puts the plain header back.
    await page.goto(SETTINGS);
    await page.locator('input[name="listing_header_image"]').fill('');
    await Promise.all([page.waitForURL(/updated=1/), page.click('.bw-savebar button[type="submit"]')]);
    await expect(page.locator('input[name="listing_header_image"]')).toHaveValue('');
  });
});
