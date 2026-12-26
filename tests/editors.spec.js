// The edit screens that replace ACF's: properties, units and reviews on the shared page editor, category fields on
// WordPress's own category forms and two user fields on the profile screen.
// A small set-up plugin writes every field the way ACF stored it (straight into the meta tables), including values the
// editor's own cleaning would change, and dumps the raw rows so untouched fields can be compared byte for byte.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-editors-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	if ( ! current_user_can( 'manage_options' ) || ! isset( $_GET['sl_esf_ed'] ) ) {
		return;
	}
	global $wpdb;
	$mode = $_GET['sl_esf_ed'];
	$flag = '_sl_esf_ed_fixture';

	if ( 'cleanup' === $mode ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit', 'review', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => $flag, 'meta_value' => '1' ] ) as $p ) {
			wp_delete_post( $p->ID, true );
		}
		foreach ( get_terms( [ 'taxonomy' => 'collections', 'fields' => 'ids', 'hide_empty' => false, 'meta_key' => $flag, 'meta_value' => '1' ] ) as $term_id ) {
			wp_delete_term( $term_id, 'collections' );
		}
		require_once ABSPATH . 'wp-admin/includes/user.php';
		foreach ( get_users( [ 'meta_key' => $flag, 'meta_value' => '1' ] ) as $u ) {
			wp_delete_user( $u->ID );
		}
		exit( 'cleaned' );
	}

	// Every stored row for one post, term or user, exactly as it sits in the table.
	if ( 'dump' === $mode ) {
		$kind  = $_GET['kind'];
		$table = [ 'post' => $wpdb->postmeta, 'term' => $wpdb->termmeta, 'user' => $wpdb->usermeta ][ $kind ];
		$col   = $kind . '_id';
		$id_col = 'user' === $kind ? 'umeta_id' : 'meta_id';
		$rows  = $wpdb->get_results( $wpdb->prepare( "SELECT meta_key, meta_value FROM $table WHERE $col = %d ORDER BY $id_col", (int) $_GET['id'] ), ARRAY_A );
		$out   = [];
		foreach ( $rows as $row ) {
			$out[ $row['meta_key'] ] = $row['meta_value'];
		}
		if ( 'post' === $kind ) {
			$out['(title)'] = $wpdb->get_var( $wpdb->prepare( "SELECT post_title FROM $wpdb->posts WHERE ID = %d", (int) $_GET['id'] ) );
		}
		exit( wp_json_encode( $out ) );
	}

	if ( 'field' === $mode ) {
		wp_cache_flush();
		exit( wp_json_encode( sl_esf_field( $_GET['key'], (int) $_GET['id'], $_GET['kind'] ?? 'post' ) ) );
	}

	$put = function ( $table, $col, $id, $key, $value ) use ( $wpdb ) {
		$wpdb->insert( $table, [ $col => $id, 'meta_key' => $key, 'meta_value' => $value ] );
	};
	$make = function ( $type, $title ) use ( $put, $wpdb, $flag ) {
		$args = [ 'post_type' => $type, 'post_title' => $title, 'post_status' => 'attachment' === $type ? 'inherit' : 'publish' ];
		if ( 'attachment' === $type ) {
			$args['post_mime_type'] = 'image/jpeg';
		}
		$id = wp_insert_post( $args );
		$put( $wpdb->postmeta, 'post_id', $id, $flag, '1' );
		return $id;
	};

	$a12 = $make( 'attachment', 'Editors picture one' );
	$a7  = $make( 'attachment', 'Editors picture two' );
	$a30 = $make( 'attachment', 'Editors picture three' );
	$p   = $make( 'property', 'Editors Villa' );
	$u1  = $make( 'unit', 'Editors Unit One' );
	$u2  = $make( 'unit', 'Editors Unit Two' );
	$r1  = $make( 'review', 'Editors Review One' );
	$r2  = $make( 'review', 'Editors Review Two' );

	// Every property field filled as ACF stored it, including values the editor's own cleaning would change if it
	// ever rewrote a field nobody touched: an iframe and a script in rich text, an encoded comma in a link, tags and
	// double spaces in plain text, a number with a leading zero.
	$fields = [
		'google_map_link'      => 'https://maps.example.com/?q=51.5%2C-0.1',
		'road_details'         => 'Take the A1 & M25 <em>junction</em>  north',
		'rail_description'     => 'Nearest station: Kings Cross',
		'air_details'          => 'Fly to Heathrow',
		'image_gallery'        => serialize( [ (string) $a12, (string) $a7, (string) $a30 ] ),
		'tagline'              => 'Sleeps the lot',
		'location'             => 'Cotswolds, England',
		'booking_link'         => 'https://book.example.com/villa?ref=a%20b',
		'pricing_overview'     => 'From £1,200 a week',
		'short_description'    => "Line one\\r\\nLine two  with  <b>bold</b>",
		'description'          => '<p>Hello</p><iframe src="https://example.com/map"></iframe><script>x()</script>',
		'total_units'          => '3',
		'total_guests'         => '12',
		'total_bedrooms'       => '04',
		'stay_details'         => '<p>Stay <strong>well</strong></p>',
		'room_image'           => (string) $a12,
		'room_description'     => '<p>Rooms</p>',
		'activity_image'       => (string) $a7,
		'activity_description' => '<p>Things to do</p>',
		'location_image'       => (string) $a30,
		'location_description' => '<p>Where it is</p>',
		'property_has_reviews' => 'False',
		'select_reviews'       => serialize( [ (string) $r1, (string) $r2 ] ),
		'team_image'           => (string) $a7,
		'team_description'     => '<p>The team</p>',
		'property_has_units'   => 'True',
		'select_units'         => serialize( [ (string) $u1 ] ),
	];
	foreach ( $fields as $key => $value ) {
		$put( $wpdb->postmeta, 'post_id', $p, $key, $value );
		// ACF's own reference row beside each value.
		$put( $wpdb->postmeta, 'post_id', $p, '_' . $key, 'field_' . $key );
	}
	$put( $wpdb->postmeta, 'post_id', $u1, 'unit_property', (string) $p );

	// A property with nothing saved in its two Yes/No fields.
	$e = $make( 'property', 'Editors Empty Villa' );

	// An author with a draft property and unit of their own, beside an administrator's property B whose units the
	// author may not edit: one published, one draft.
	$author_pass = 'Pw-' . wp_generate_password( 12, false );
	$author_name = 'editorsauthor' . wp_generate_password( 6, false );
	$author      = wp_create_user( $author_name, $author_pass, $author_name . '@example.com' );
	( new WP_User( $author ) )->set_role( 'author' );
	$put( $wpdb->usermeta, 'user_id', $author, $flag, '1' );
	$own = function ( $type, $title ) use ( $make, $author ) {
		$id = $make( $type, $title );
		wp_update_post( [ 'ID' => $id, 'post_author' => $author, 'post_status' => 'draft' ] );
		return $id;
	};
	$pa = $own( 'property', 'Editors Author Villa' );
	$ua = $own( 'unit', 'Editors Author Unit' );
	$pb = $make( 'property', 'Editors Admin Villa' );
	$ub = $make( 'unit', 'Editors Admin Unit' );
	$ud = $make( 'unit', 'Editors Admin Draft Unit' );
	wp_update_post( [ 'ID' => $ud, 'post_status' => 'draft' ] );
	$put( $wpdb->postmeta, 'post_id', $pb, 'select_units', serialize( [ (string) $ub, (string) $ud ] ) );
	$put( $wpdb->postmeta, 'post_id', $ub, 'unit_property', (string) $pb );
	$put( $wpdb->postmeta, 'post_id', $ud, 'unit_property', (string) $pb );

	$term = wp_insert_term( 'Editors Collection ' . wp_generate_password( 4, false ), 'collections' );
	$t    = $term['term_id'];
	$put( $wpdb->termmeta, 'term_id', $t, $flag, '1' );
	$put( $wpdb->termmeta, 'term_id', $t, 'featured_image', (string) $a12 );
	$put( $wpdb->termmeta, 'term_id', $t, 'short_description', 'Short <b>bold</b>  words' );
	$put( $wpdb->termmeta, 'term_id', $t, 'secondary_description', "Second\\r\\nline" );

	$user = wp_create_user( 'editorsuser' . wp_generate_password( 6, false ), wp_generate_password(), 'editors' . wp_generate_password( 6, false ) . '@example.com' );
	$put( $wpdb->usermeta, 'user_id', $user, $flag, '1' );
	$put( $wpdb->usermeta, 'user_id', $user, 'contact_number', '+44 1234 567890' );
	$put( $wpdb->usermeta, 'user_id', $user, 'profile_image', (string) $a30 );
	$put( $wpdb->usermeta, 'user_id', $user, 'favourites', serialize( [ (string) $p ] ) );

	wp_cache_flush();
	exit( wp_json_encode( compact( 'a12', 'a7', 'a30', 'p', 'u1', 'u2', 'r1', 'r2', 't', 'user', 'e', 'author_name', 'author_pass', 'pa', 'ua', 'pb', 'ub', 'ud' ) ) );
}, 200 );
`;

test.describe.serial('Edit screens', () => {
  let admin;
  let ids;

  const call = async (params) => {
    const qs = new URLSearchParams(params).toString();
    const body = await (await admin.request.get(`/?${qs}`)).text();
    try { return JSON.parse(body); } catch (e) { throw new Error(body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(-600)); }
  };
  const dump = (kind, id) => call({ sl_esf_ed: 'dump', kind, id });
  const field = (key, id, kind = 'post') => call({ sl_esf_ed: 'field', key, id, kind });

  // Opens a record's editor and waits until it has drawn its fields.
  const openEditor = async (page, screen, id) => {
    await page.goto(`/wp-admin/admin.php?page=${screen}&id=${id}`);
    await expect(page.locator('#bw-page-editor .bw-savebar')).toBeVisible({ timeout: 30_000 });
  };
  const save = async (page) => {
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.locator('#bw-page-editor .bw-notice--success')).toBeVisible({ timeout: 30_000 });
  };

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
    await admin.request.get('/?sl_esf_ed=cleanup');
    ids = await call({ sl_esf_ed: 'setup' });
  });

  test.afterAll(async () => {
    await admin?.request.get('/?sl_esf_ed=cleanup');
    fs.rmSync(MU_FILE, { force: true });
    await admin?.close();
  });

  test('property editor keeps everything', async () => {
    const before = await dump('post', ids.p);
    const page = await admin.newPage();
    await openEditor(page, 'hiraste-property', ids.p);
    await expect(page.locator('#tagline')).toHaveValue('Sleeps the lot');
    await page.fill('#tagline', 'Sleeps everyone');
    await save(page);
    await page.close();

    const after = await dump('post', ids.p);
    expect(after.tagline).toBe('Sleeps everyone');
    expect({ ...after, tagline: before.tagline }).toEqual(before);
    expect(await field('image_gallery', ids.p)).toEqual([ids.a12, ids.a7, ids.a30]);
  });

  test('gallery reorder saves in order', async () => {
    const page = await admin.newPage();
    await openEditor(page, 'hiraste-property', ids.p);
    const rows = page.locator('#bw-page-editor .bw-repeater__row');
    await expect(rows).toHaveCount(3);
    await rows.nth(2).getByRole('button', { name: 'Move up' }).click();
    await rows.nth(1).getByRole('button', { name: 'Move up' }).click();
    await save(page);
    await page.close();

    // The third picture first, the other two in their old order.
    expect(await field('image_gallery', ids.p)).toEqual([ids.a30, ids.a12, ids.a7]);
    expect((await dump('post', ids.p)).image_gallery)
      .toBe(`a:3:{i:0;s:${String(ids.a30).length}:"${ids.a30}";i:1;s:${String(ids.a12).length}:"${ids.a12}";i:2;s:${String(ids.a7).length}:"${ids.a7}";}`);
  });

  test('linking a unit from the property', async () => {
    const page = await admin.newPage();
    await openEditor(page, 'hiraste-property', ids.p);
    await page.getByRole('tab', { name: /Units and reviews/ }).click();
    await page.locator('.bw-scrolllist label', { hasText: 'Editors Unit Two' }).locator('input').check();
    await save(page);
    await page.close();

    expect(await field('select_units', ids.p)).toEqual([ids.u1, ids.u2]);
    expect(await field('unit_property', ids.u2)).toBe(ids.p);
  });

  test('unit and review editors open on their own fields', async () => {
    const page = await admin.newPage();
    await openEditor(page, 'hiraste-unit', ids.u1);
    await expect(page.locator('#unit_property')).toHaveValue(String(ids.p));
    await page.getByRole('tab', { name: /Guest data/ }).click();
    await expect(page.locator('#total_bathrooms')).toBeVisible();
    await openEditor(page, 'hiraste-review', ids.r1);
    await expect(page.locator('#first_name')).toBeVisible();
    // A record of another type is refused rather than shown blank.
    await page.goto(`/wp-admin/admin.php?page=hiraste-review&id=${ids.p}`);
    await expect(page.locator('#bw-page-editor .bw-notice--danger')).toBeVisible({ timeout: 30_000 });
    await page.close();
  });

  test("changed fields are saved in ACF's shapes", async () => {
    const page = await admin.newPage();
    await openEditor(page, 'hiraste-unit', ids.u2);
    await page.fill('#title', 'Editors Unit Two Renamed');
    await page.getByRole('tab', { name: /Guest data/ }).click();
    await page.fill('#total_guests', '6');
    await save(page);
    await page.close();

    const after = await dump('post', ids.u2);
    expect(after['(title)']).toBe('Editors Unit Two Renamed');
    expect(after.total_guests).toBe('6');
    expect(after.unit_property).toBe(String(ids.p));
    expect(after.total_rooms).toBeUndefined();
  });

  test('the Edit links open the editor', async () => {
    const page = await admin.newPage();
    await page.goto('/wp-admin/edit.php?post_type=property');
    const href = await page.locator(`#post-${ids.p} a.row-title`).getAttribute('href');
    expect(href).toContain(`page=hiraste-property&id=${ids.p}`);
    await page.close();
  });

  test('the units Yes/No can be left empty, and stays unsaved until changed', async () => {
    const page = await admin.newPage();
    await openEditor(page, 'hiraste-property', ids.e);
    await page.getByRole('tab', { name: /Units and reviews/ }).click();
    await expect(page.locator('#property_has_units')).toHaveValue('');
    await expect(page.locator('#property_has_reviews')).toHaveValue('True');
    await page.getByRole('tab', { name: /General/ }).click();
    await page.fill('#tagline', 'Nothing else changed');
    await save(page);
    const untouched = await dump('post', ids.e);
    expect(untouched.tagline).toBe('Nothing else changed');
    expect(untouched).not.toHaveProperty('property_has_units');
    expect(untouched).not.toHaveProperty('property_has_reviews');

    await openEditor(page, 'hiraste-property', ids.p);
    await page.getByRole('tab', { name: /Units and reviews/ }).click();
    await expect(page.locator('#property_has_units')).toHaveValue('True');
    await page.selectOption('#property_has_units', '');
    await save(page);
    await page.close();
    expect((await dump('post', ids.p)).property_has_units).toBe('');
  });

  test("an author cannot link or unlink another property's units", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/wp-login.php', { timeout: 60_000 });
    await page.fill('#user_login', ids.author_name);
    await page.fill('#user_pass', ids.author_pass);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/, { waitUntil: 'commit', timeout: 60_000 });

    // Only the author's own unit is offered; the administrator's units, draft or not, are not listed.
    await openEditor(page, 'hiraste-property', ids.pa);
    await page.getByRole('tab', { name: /Units and reviews/ }).click();
    const list = page.locator('.bw-scrolllist').first();
    await expect(list).toContainText('Editors Author Unit');
    await expect(list).not.toContainText('Editors Admin Unit');
    await expect(list).not.toContainText('Editors Admin Draft Unit');

    // A crafted save naming the administrator's units links only the author's own.
    const nonce = await page.evaluate(() => window.blueworxPageEditor.nonce);
    const headers = { 'X-WP-Nonce': nonce };
    const route = (screen) => `/wp-json/blueworx-page-editor/v1/${screen}`;
    const loaded = await (await context.request.get(`${route('hiraste-property')}?id=${ids.pa}`, { headers })).json();
    const saved = await context.request.post(route('hiraste-property'), {
      headers,
      data: { id: ids.pa, values: { ...loaded.values, select_units: [String(ids.ua), String(ids.ub), String(ids.ud)] } },
    });
    expect(saved.status()).toBe(200);
    expect(await field('select_units', ids.pa)).toEqual([ids.ua]);
    expect(await field('select_units', ids.pb)).toEqual([ids.ub, ids.ud]);
    expect(await field('unit_property', ids.ub)).toBe(ids.pb);
    expect(await field('unit_property', ids.ud)).toBe(ids.pb);

    // Moving the author's own unit to the administrator's property is refused, and so is opening that property's unit.
    const unitLoaded = await (await context.request.get(`${route('hiraste-unit')}?id=${ids.ua}`, { headers })).json();
    const moved = await context.request.post(route('hiraste-unit'), {
      headers,
      data: { id: ids.ua, values: { ...unitLoaded.values, unit_property: ids.pb } },
    });
    expect(moved.status()).toBe(422);
    expect((await moved.json()).errors).toHaveProperty('unit_property');
    const foreign = await context.request.post(route('hiraste-unit'), {
      headers,
      data: { id: ids.ub, values: { unit_property: 0 } },
    });
    expect(foreign.status()).toBe(422);
    expect(await field('unit_property', ids.ua)).toBe(ids.pa);
    expect(await field('unit_property', ids.ub)).toBe(ids.pb);
    expect(await field('select_units', ids.pb)).toEqual([ids.ub, ids.ud]);
    await context.close();
  });

  test('category fields', async () => {
    const before = await dump('term', ids.t);
    const page = await admin.newPage();
    await page.goto(`/wp-admin/term.php?taxonomy=collections&tag_ID=${ids.t}`);
    const short = page.locator('textarea[name="sl_esf_term[short_description]"]');
    await expect(short).toHaveValue('Short <b>bold</b>  words');
    await short.fill('A new short description');
    await page.locator('#edittag input[type="submit"]').click();
    await page.waitForLoadState('domcontentloaded');
    await page.close();

    const after = await dump('term', ids.t);
    expect(after.short_description).toBe('A new short description');
    expect({ ...after, short_description: before.short_description }).toEqual(before);
  });

  test('user fields', async () => {
    const before = await dump('user', ids.user);
    const page = await admin.newPage();
    await page.goto(`/wp-admin/user-edit.php?user_id=${ids.user}`);
    await expect(page.locator('[name*="favourites"]')).toHaveCount(0);
    const phone = page.locator('input[name="sl_esf_user[contact_number]"]');
    await expect(phone).toHaveValue('+44 1234 567890');
    await phone.fill('+44 9999 000111');
    await page.locator('#your-profile #submit').click();
    await page.waitForLoadState('domcontentloaded');
    await page.close();

    const after = await dump('user', ids.user);
    expect(after.contact_number).toBe('+44 9999 000111');
    expect(after.favourites).toBe(before.favourites);
    expect(after.profile_image).toBe(before.profile_image);
  });
});
