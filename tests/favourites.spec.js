// Favourites: the signed-out heart goes to sign in, the saved list (shortcode and dashboard tab) and removing from it.
//
// The test site has no Hiraste properties, so each run adds a small set-up plugin of its own (a "property" post type,
// three properties, two pages, a stand-in for the theme's dashboard views) and takes it away again, with the saved
// list it set on the admin user.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-favourites-set-up.php');

const SET_UP = `<?php
// The theme's dashboard views: a stand-in that applies the same filter.
if ( ! function_exists( 'blueworx_store_views' ) ) {
	function blueworx_store_views() {
		return apply_filters( 'blueworx_store_views', [
			[ 'key' => 'dashboard', 'label' => 'Dashboard', 'title' => 'Your account', 'lede' => '', 'icon' => 'layout-dashboard', 'where' => 'both', 'blocks' => [], 'shortcode' => '' ],
			[ 'key' => 'orders', 'label' => 'Orders', 'title' => 'Orders', 'lede' => '', 'icon' => 'shopping-cart', 'where' => 'side', 'blocks' => [], 'shortcode' => '' ],
		] );
	}
}
if ( isset( $_GET['sl_esf_fav_suredash'] ) ) {
	add_filter( 'option_active_plugins', function ( $plugins ) {
		return array_merge( (array) $plugins, [ 'suredash/suredash.php' ] );
	} );
}
if ( isset( $_GET['sl_esf_fav_alert'] ) ) {
	add_filter( 'sl_esf_favourites_send_to_sign_in', '__return_false' );
}
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );

	$ids = function () {
		$out = [];
		foreach ( [ 'a', 'b', 'c' ] as $k ) {
			$p = get_posts( [ 'post_type' => 'property', 'post_status' => 'any', 'name' => 'sl-fav-' . $k, 'numberposts' => 1 ] );
			$out[ $k ] = $p ? $p[0]->ID : 0;
		}
		return $out;
	};

	if ( isset( $_GET['sl_esf_fav_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'page' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_fav_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		$saved = get_option( 'sl_esf_fav_original' );
		if ( is_array( $saved ) ) {
			if ( $saved['had'] ) {
				update_user_meta( $saved['user'], 'favourites', $saved['value'] );
			} else {
				delete_user_meta( $saved['user'], 'favourites' );
			}
		}
		delete_option( 'sl_esf_fav_original' );
		delete_option( 'sl_esf_fav_set_up_done' );
		exit( 'cleaned' );
	}

	if ( 'v1' !== get_option( 'sl_esf_fav_set_up_done' ) ) {
		update_option( 'sl_esf_fav_set_up_done', 'v1' );
		$made = [];
		foreach ( [ 'a', 'b', 'c' ] as $k ) {
			$made[ $k ] = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => 'Favvilla ' . strtoupper( $k ), 'post_name' => 'sl-fav-' . $k, 'meta_input' => [ '_sl_esf_fav_fixture' => '1' ] ] );
		}
		// A page with only the heart, and a page with the saved list.
		wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Fav heart', 'post_name' => 'sl-fav-heart', 'post_content' => '[favourite_button post_id="' . $made['a'] . '"]', 'meta_input' => [ '_sl_esf_fav_fixture' => '1' ] ] );
		wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Fav list', 'post_name' => 'sl-fav-list', 'post_content' => '[hiraste_favourites]', 'meta_input' => [ '_sl_esf_fav_fixture' => '1' ] ] );
	}

	if ( isset( $_GET['sl_esf_fav_ids'] ) ) {
		wp_send_json( $ids() );
	}
	if ( isset( $_GET['sl_esf_fav_views'] ) ) {
		wp_send_json( blueworx_store_views() );
	}
	// Admin only from here on: read, set or empty the signed-in person's list; draft or publish a property.
	if ( ! is_user_logged_in() || ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$uid = get_current_user_id();
	if ( isset( $_GET['sl_esf_fav_read'] ) ) {
		wp_send_json( array_map( 'strval', (array) get_user_meta( $uid, 'favourites', true ) ) );
	}
	if ( isset( $_GET['sl_esf_fav_set'] ) ) {
		if ( false === get_option( 'sl_esf_fav_original' ) ) {
			$had = metadata_exists( 'user', $uid, 'favourites' );
			update_option( 'sl_esf_fav_original', [ 'user' => $uid, 'had' => $had, 'value' => get_user_meta( $uid, 'favourites', true ) ] );
		}
		$list = [];
		foreach ( array_filter( explode( ',', (string) $_GET['sl_esf_fav_set'] ) ) as $k ) {
			$list[] = (string) $ids()[ $k ]; // ACF's shape: ID strings.
		}
		update_user_meta( $uid, 'favourites', $list );
		exit( 'set' );
	}
	if ( isset( $_GET['sl_esf_fav_status'] ) ) {
		wp_update_post( [ 'ID' => $ids()[ $_GET['sl_esf_fav_status'] ], 'post_status' => $_GET['to'] ] );
		exit( 'status' );
	}
}, 20 );
`;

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

test.describe.serial('Favourites', () => {
  let admin;
  let ids;

  test.beforeAll(async ({ request, browser }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
    ids = await (await request.get('/?sl_esf_fav_ids=1')).json();
    admin = await signIn(browser);
  });

  test.afterAll(async ({ request }) => {
    await admin?.page.goto('/?sl_esf_fav_cleanup=1');
    await request.get('/?sl_esf_fav_cleanup=1', { timeout: 60_000 });
    await admin?.context.close();
    fs.rmSync(MU_FILE, { force: true });
  });

  const read = async () => (await (await admin.context.request.get('/?sl_esf_fav_read=1')).json());
  const set = async (keys) => { await admin.context.request.get('/?sl_esf_fav_set=' + keys); };
  const titles = (page) => page.locator('.sl-esf-favourites .sl-esf-card__title').allTextContents();

  test('signed out: pressing the heart goes to sign in and back', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
    await page.goto('/?pagename=sl-fav-heart');
    const here = page.url();
    await page.locator('.sl-favourite-btn').click();
    await page.waitForURL(/wp-login\.php/, { timeout: 30_000 });
    expect(dialogs).toEqual([]);
    expect(new URL(page.url()).searchParams.get('redirect_to')).toBe(here);
    await page.fill('#user_login', ADMIN_USER);
    await page.fill('#user_pass', ADMIN_PASS);
    await page.click('#wp-submit');
    await page.waitForURL(/sl-fav-heart/, { timeout: 60_000 });
    await expect(page.locator('.sl-favourite-btn')).toHaveCount(1);
  });

  test('signed out, with the sign-in switched off: the old notice shows and the page stays', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
    await page.goto('/?pagename=sl-fav-heart&sl_esf_fav_alert=1');
    const here = page.url();
    await page.locator('.sl-favourite-btn').click();
    await expect.poll(() => dialogs.length).toBe(1);
    expect(dialogs[0]).toBe('Please log in to save favourites.');
    expect(page.url()).toBe(here);
  });

  test('signed out, with SureDash in the active plugins: the old notice shows', async ({ page }) => {
    const dialogs = [];
    page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
    await page.goto('/?pagename=sl-fav-heart&sl_esf_fav_suredash=1');
    const here = page.url();
    await page.locator('.sl-favourite-btn').click();
    await expect.poll(() => dialogs.length).toBe(1);
    expect(page.url()).toBe(here);
  });

  test('signed in: pressing the heart saves and the list shows it', async () => {
    const page = admin.page;
    await set('');
    await page.goto('/?pagename=sl-fav-heart');
    await page.locator('.sl-favourite-btn').click();
    await expect(page.locator('.sl-favourite-btn.is-active')).toHaveCount(1);
    expect(await read()).toEqual([String(ids.a)]);
    await page.goto('/?pagename=sl-fav-list');
    expect(await titles(page)).toEqual(['Favvilla A']);
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  test('existing saved lists in ACF\'s shape still read, newest saved first', async () => {
    const page = admin.page;
    await set('a,b,c');
    expect(await read()).toEqual([String(ids.a), String(ids.b), String(ids.c)]);
    await page.goto('/?pagename=sl-fav-list');
    expect(await titles(page)).toEqual(['Favvilla C', 'Favvilla B', 'Favvilla A']);
  });

  test('pressing it again removes it from the list', async () => {
    const page = admin.page;
    await set('a,b');
    await page.goto('/?pagename=sl-fav-list');
    await expect(page.locator('.sl-esf-favourites .sl-esf-card')).toHaveCount(2);
    await page.locator('.sl-esf-favourites .sl-esf-card', { hasText: 'Favvilla B' }).locator('.sl-favourite-btn').click();
    await expect(page.locator('.sl-esf-favourites .sl-esf-card')).toHaveCount(1);
    expect(await read()).toEqual([String(ids.a)]);
    await page.locator('.sl-esf-favourites .sl-esf-card .sl-favourite-btn').click();
    await expect(page.locator('.sl-esf-favourites .sl-esf-card')).toHaveCount(0);
    await expect(page.locator('.sl-esf-favourites__empty')).toBeVisible();
    await expect(page.locator('.sl-esf-favourites__empty')).toContainText('Nothing saved yet. Press the heart on any property to save it.');
  });

  test('a property later unpublished is left out', async () => {
    const page = admin.page;
    await set('a,b');
    await admin.context.request.get('/?sl_esf_fav_status=b&to=draft');
    await page.goto('/?pagename=sl-fav-list');
    expect(await titles(page)).toEqual(['Favvilla A']);
    await admin.context.request.get('/?sl_esf_fav_status=b&to=publish');
  });

  test('empty list shows the empty message and link', async () => {
    const page = admin.page;
    await set('');
    await page.goto('/?pagename=sl-fav-list');
    const empty = page.locator('.sl-esf-favourites__empty');
    await expect(empty).toContainText('Nothing saved yet. Press the heart on any property to save it.');
    const link = empty.getByRole('link', { name: 'Find a property' });
    expect(new URL(await link.getAttribute('href'), 'http://x').pathname).toBe('/properties/');
  });

  test('signed out the list asks to sign in', async ({ page }) => {
    await page.goto('/?pagename=sl-fav-list');
    const note = page.locator('.sl-esf-favourites');
    await expect(note).toContainText('Sign in to see your saved properties.');
    await expect(note.getByRole('link').first()).toHaveAttribute('href', /wp-login\.php/);
  });

  test('the dashboard shows a Favourites tab when the theme offers views', async ({ request }) => {
    const views = await (await request.get('/?sl_esf_fav_views=1')).json();
    expect(views.map((v) => v.key)).toEqual(['dashboard', 'favourites', 'orders']);
    expect(views[1]).toEqual({
      key: 'favourites', label: 'Favourites', title: 'Your favourites', lede: 'The properties you have saved.',
      icon: 'heart', where: 'both', blocks: [], shortcode: 'hiraste_favourites',
    });
  });
});
