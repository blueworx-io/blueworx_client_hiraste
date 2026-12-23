// A property's units and each unit's property stay linked from both sides, as ACF kept them.
// A small set-up plugin makes the posts, writes meta with update_post_meta and prints what sl_esf_field() reads back.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-unit-link-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	if ( ! current_user_can( 'manage_options' ) || ! isset( $_GET['sl_esf_ul'] ) ) {
		return;
	}
	$mode = $_GET['sl_esf_ul'];
	if ( 'cleanup' === $mode ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_ul_fixture', 'meta_value' => '1' ] ) as $p ) {
			wp_delete_post( $p->ID, true );
		}
		exit( 'cleaned' );
	}
	if ( 'setup' === $mode ) {
		$make = function ( $type, $title ) {
			$id = wp_insert_post( [ 'post_type' => $type, 'post_title' => $title, 'post_status' => 'publish' ] );
			add_post_meta( $id, '_sl_esf_ul_fixture', '1' );
			return $id;
		};
		exit( wp_json_encode( [
			'p'  => $make( 'property', 'Link P' ),
			'q'  => $make( 'property', 'Link Q' ),
			'u1' => $make( 'unit', 'Link U1' ),
			'u2' => $make( 'unit', 'Link U2' ),
			'u3' => $make( 'unit', 'Link U3' ),
		] ) );
	}
	$id  = (int) $_GET['id'];
	$key = $_GET['key'];
	if ( 'set' === $mode ) {
		update_post_meta( $id, $key, json_decode( wp_unslash( $_GET['value'] ), true ) );
	} elseif ( 'delete' === $mode ) {
		delete_post_meta( $id, $key );
	}
	wp_cache_delete( $id, 'post_meta' );
	exit( wp_json_encode( sl_esf_field( $key, $id ) ) );
}, 200 );
`;

test.describe.serial('Unit and property link', () => {
  let admin;
  let ids;

  const call = async (mode, params = {}) => {
    const qs = new URLSearchParams({ sl_esf_ul: mode, ...params }).toString();
    const body = await (await admin.request.get(`/?${qs}`)).text();
    try { return JSON.parse(body); } catch (e) { throw new Error(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(-600)); }
  };
  const set = (id, key, value) => call('set', { id, key, value: JSON.stringify(value) });
  const field = (key, id) => call('read', { id, key });
  const unset = (id, key) => call('delete', { id, key });

  test.beforeAll(async ({ browser }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/wp-login.php', { timeout: 60_000 });
    await page.fill('#user_login', ADMIN_USER);
    await page.fill('#user_pass', ADMIN_PASS);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/, { waitUntil: 'commit', timeout: 60_000 });
    admin = context;
    await admin.request.get('/?sl_esf_ul=cleanup');
    ids = await call('setup');
  });

  test.afterAll(async () => {
    await admin?.request.get('/?sl_esf_ul=cleanup');
    fs.rmSync(MU_FILE, { force: true });
    await admin?.close();
  });

  test('links units and properties from both sides', async () => {
    const { p, q, u1, u2, u3 } = ids;

    await set(p, 'select_units', [u1, u2]);
    expect(await field('unit_property', u1)).toBe(p);
    expect(await field('unit_property', u2)).toBe(p);

    await set(p, 'select_units', [u2]);
    expect(await field('unit_property', u1)).toBe(0);

    await set(u3, 'unit_property', p);
    expect(await field('select_units', p)).toEqual([u2, u3]);

    await set(u3, 'unit_property', q);
    expect(await field('select_units', p)).toEqual([u2]);
    expect(await field('select_units', q)).toEqual([u3]);

    await set(q, 'select_units', [u2]);
    expect(await field('select_units', p)).toEqual([]);
    expect(await field('unit_property', u2)).toBe(q);
    expect(await field('unit_property', u3)).toBe(0);
  });

  test('deleting a link removes it from the other side', async () => {
    const { p, u1, u2 } = ids;
    await set(p, 'select_units', [u1, u2]);
    await unset(u1, 'unit_property');
    expect(await field('select_units', p)).toEqual([u2]);
    await unset(p, 'select_units');
    expect(await field('unit_property', u2)).toBe(0);
  });

  test('ignores IDs of the wrong type', async () => {
    const { p, q, u1 } = ids;
    await set(p, 'select_units', [q, u1]);
    expect(await field('unit_property', u1)).toBe(p);
    expect(await field('unit_property', q)).toBe(0);
    await set(u1, 'unit_property', u1);
    expect(await field('select_units', p)).toEqual([q]);
    expect(await field('select_units', u1)).toEqual([]);
  });
});
