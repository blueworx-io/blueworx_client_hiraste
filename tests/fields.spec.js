// Every Hiraste field, read and written the way ACF stored it, so ACF can come off.
// The test site has no ACF, so a small set-up plugin writes the stored values exactly as ACF does (straight into the
// meta tables) and prints what sl_esf_field() reads back. It is taken away again with everything it made.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-fields-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	if ( ! current_user_can( 'manage_options' ) || ! isset( $_GET['sl_esf_fields'] ) ) {
		return;
	}
	global $wpdb;
	$out = [];
	$mark = function ( $table, $col, $id ) use ( $wpdb ) {
		$wpdb->insert( $table, [ $col => $id, 'meta_key' => '_sl_esf_fields_fixture', 'meta_value' => '1' ] );
	};

	if ( 'cleanup' === $_GET['sl_esf_fields'] ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_fields_fixture', 'meta_value' => '1' ] ) as $p ) {
			wp_delete_post( $p->ID, true );
		}
		foreach ( get_terms( [ 'taxonomy' => 'amenities', 'fields' => 'ids', 'hide_empty' => false, 'meta_key' => '_sl_esf_fields_fixture', 'meta_value' => '1' ] ) as $term_id ) {
			wp_delete_term( $term_id, 'amenities' );
		}
		require_once ABSPATH . 'wp-admin/includes/user.php';
		foreach ( get_users( [ 'meta_key' => '_sl_esf_fields_fixture', 'meta_value' => '1' ] ) as $u ) {
			wp_delete_user( $u->ID );
		}
		exit( 'cleaned' );
	}

	// What is stored for a field, as it sits in the table.
	if ( 'raw' === $_GET['sl_esf_fields'] ) {
		$table = [ 'post' => $wpdb->postmeta, 'term' => $wpdb->termmeta ][ $_GET['kind'] ];
		$col   = 'post' === $_GET['kind'] ? 'post_id' : 'term_id';
		exit( (string) $wpdb->get_var( $wpdb->prepare( "SELECT meta_value FROM $table WHERE $col = %d AND meta_key = %s", (int) $_GET['id'], $_GET['key'] ) ) );
	}

	$property = wp_insert_post( [ 'post_type' => 'property', 'post_title' => 'Fields Villa', 'post_status' => 'publish' ] );
	$empty    = wp_insert_post( [ 'post_type' => 'property', 'post_title' => 'Fields Empty', 'post_status' => 'publish' ] );
	$unit     = wp_insert_post( [ 'post_type' => 'unit', 'post_title' => 'Fields Unit', 'post_status' => 'publish' ] );
	$term     = wp_insert_term( 'Fields Pool', 'amenities' );
	if ( is_wp_error( $term ) ) {
		$term = [ 'term_id' => (int) $term->get_error_data() ];
	}
	$user     = wp_create_user( 'fieldsuser' . wp_generate_password( 6, false ), wp_generate_password(), 'fields' . wp_generate_password( 6, false ) . '@example.com' );
	$mark( $wpdb->postmeta, 'post_id', $property );
	$mark( $wpdb->postmeta, 'post_id', $empty );
	$mark( $wpdb->postmeta, 'post_id', $unit );
	$mark( $wpdb->termmeta, 'term_id', $term['term_id'] );
	$mark( $wpdb->usermeta, 'user_id', $user );

	// Written as ACF writes: serialised arrays of ID strings, IDs and numbers as strings.
	$put = function ( $table, $col, $id, $key, $value ) use ( $wpdb ) {
		$wpdb->insert( $table, [ $col => $id, 'meta_key' => $key, 'meta_value' => $value ] );
	};
	$put( $wpdb->postmeta, 'post_id', $property, 'image_gallery', serialize( [ '12', '7', '30' ] ) );
	$put( $wpdb->postmeta, 'post_id', $property, 'select_units', serialize( [ '5', '6' ] ) );
	$put( $wpdb->postmeta, 'post_id', $property, 'tagline', 'Sleeps the lot' );
	$put( $wpdb->postmeta, 'post_id', $unit, 'unit_property', '9' );
	$put( $wpdb->postmeta, 'post_id', $unit, 'total_guests', '14' );
	$put( $wpdb->termmeta, 'term_id', $term['term_id'], 'featured_image', '44' );
	$put( $wpdb->usermeta, 'user_id', $user, 'favourites', serialize( [ '9' ] ) );

	foreach ( [ $property, $unit ] as $cached ) {
		wp_cache_delete( $cached, 'post_meta' );
	}
	$out = [
		'property'                 => $property,
		'empty'                    => $empty,
		'unit'                     => $unit,
		'term'                     => $term['term_id'],
		'user'                     => $user,
		'image_gallery'            => sl_esf_field( 'image_gallery', $property ),
		'select_units'             => sl_esf_field( 'select_units', $property ),
		'tagline'                  => sl_esf_field( 'tagline', $property ),
		'unit_property'            => sl_esf_field( 'unit_property', $unit ),
		'total_guests'             => sl_esf_field( 'total_guests', $unit ),
		'term_featured_image'      => sl_esf_field( 'featured_image', $term['term_id'], 'term' ),
		'user_favourites'          => sl_esf_field( 'favourites', $user, 'user' ),
		'missing_gallery'          => sl_esf_field( 'image_gallery', $empty ),
		'missing_image'            => sl_esf_field( 'room_image', $empty ),
		'missing_number'           => sl_esf_field( 'total_units', $empty ),
		'missing_text'             => sl_esf_field( 'tagline', $empty ),
	];
	exit( wp_json_encode( $out ) );
}, 200 );
`;

test.describe.serial('Hiraste fields', () => {
  let admin;
  let headers;
  let ids;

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
    const nonce = await (await context.request.get('/wp-admin/admin-ajax.php?action=rest-nonce')).text();
    admin = context;
    headers = { 'X-WP-Nonce': nonce };
    await admin.request.get('/?sl_esf_fields=cleanup');
    const res = await admin.request.get('/?sl_esf_fields=read'); const body = await res.text(); try { ids = JSON.parse(body); } catch (e) { throw new Error(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(-600)); }
  });

  test.afterAll(async () => {
    await admin?.request.get('/?sl_esf_fields=cleanup');
    fs.rmSync(MU_FILE, { force: true });
    await admin?.close();
  });

  test("reads ACF's stored shapes", async () => {
    const out = ids;
    expect(out.image_gallery).toEqual([12, 7, 30]);
    expect(out.select_units).toEqual([5, 6]);
    expect(out.unit_property).toBe(9);
    expect(out.total_guests).toBe(14);
    expect(out.term_featured_image).toBe(44);
    expect(out.user_favourites).toEqual([9]);
    expect(out.tagline).toBe('Sleeps the lot');
    expect(out.missing_gallery).toEqual([]);
    expect(out.missing_image).toBe(0);
    expect(out.missing_number).toBe('');
    expect(out.missing_text).toBe('');
  });

  test('shows the fields to editors over REST', async ({ request }) => {
    const property = await (await admin.request.get(`/wp-json/wp/v2/property/${ids.property}?context=edit`, { headers })).json();
    expect(property.meta.tagline).toBe('Sleeps the lot');
    expect(property.meta.image_gallery).toEqual([12, 7, 30]);
    const signedOut = await request.get(`/wp-json/wp/v2/property/${ids.property}?context=edit`);
    expect(signedOut.ok()).toBe(false);
    expect(JSON.stringify(await signedOut.json())).not.toContain('booking_link');
  });

  test("keeps ACF's shapes when written over REST", async () => {
    const response = await admin.request.post(`/wp-json/wp/v2/property/${ids.empty}`, {
      headers,
      data: { meta: { image_gallery: [3, 1, 2], select_units: [8], total_guests: '6', room_image: 21 } },
    });
    expect(response.status()).toBe(200);
    const raw = async (key) => (await (await admin.request.get(`/?sl_esf_fields=raw&kind=post&id=${ids.empty}&key=${key}`)).text());
    expect(await raw('image_gallery')).toBe('a:3:{i:0;s:1:"3";i:1;s:1:"1";i:2;s:1:"2";}');
    expect(await raw('select_units')).toBe('a:1:{i:0;s:1:"8";}');
    expect(await raw('total_guests')).toBe('6');
    expect(await raw('room_image')).toBe('21');
  });
});
