// Unit and review pages have nothing of their own to show, so they send visitors to their property: a unit opens its
// details there, a review lands on the reviews. One with no published property goes to the properties list.
//
// Like tests/unit-dialog.spec.js, each run adds a small set-up plugin of its own and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-unit-review-redirect-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	if ( isset( $_GET['sl_esf_rr_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit', 'review' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_rr_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		delete_option( 'sl_esf_rr_set_up_done' );
		exit( 'cleaned' );
	}

	if ( isset( $_GET['sl_esf_rr_ids'] ) ) {
		$out = [];
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit', 'review' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_rr_fixture', 'meta_value' => '1' ] ) as $p ) {
			$out[ $p->post_name ] = [ 'id' => $p->ID, 'link' => get_permalink( $p ) ];
		}
		$out['archive'] = get_post_type_archive_link( 'property' );
		wp_send_json( $out );
	}

	if ( 'v1' === get_option( 'sl_esf_rr_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_rr_set_up_done', 'v1' );

	$make = function ( $type, $slug, $status = 'publish', $meta = [] ) {
		return wp_insert_post( [ 'post_type' => $type, 'post_status' => $status, 'post_title' => $slug, 'post_name' => $slug, 'meta_input' => array_merge( [ '_sl_esf_rr_fixture' => '1' ], $meta ) ] );
	};
	$unit        = $make( 'unit', 'rr-unit' );
	$lonely_unit = $make( 'unit', 'rr-unit-lonely' );
	$hidden_unit = $make( 'unit', 'rr-unit-hidden' );
	$review      = $make( 'review', 'rr-review' );
	$lonely_rev  = $make( 'review', 'rr-review-lonely' );
	$hidden_rev  = $make( 'review', 'rr-review-hidden' );
	$make( 'property', 'rr-property', 'publish', [ 'select_units' => [ (string) $unit ], 'select_reviews' => [ (string) $review ] ] );
	$make( 'property', 'rr-property-draft', 'draft', [ 'select_units' => [ (string) $hidden_unit ], 'select_reviews' => [ (string) $hidden_rev ] ] );
	// A review whose number is inside another's must not match it.
	$make( 'property', 'rr-property-other', 'publish', [ 'select_reviews' => [ (string) $review . '9' ] ] );
}, 120 );
`;

let ids = {};

test.describe.serial('Unit and review pages send visitors to their property', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
    ids = await (await request.get('/?sl_esf_rr_ids=1', { timeout: 60_000 })).json();
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_rr_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  const where = async (request, slug) => {
    const res = await request.get(ids[slug].link, { maxRedirects: 0 });
    return { status: res.status(), to: res.headers()['location'] || '' };
  };

  test('a unit page opens that unit on its property page', async ({ request }) => {
    const { status, to } = await where(request, 'rr-unit');
    expect(status).toBe(301);
    const url = new URL(to);
    expect(url.searchParams.get('unit_id')).toBe(String(ids['rr-unit'].id));
    url.searchParams.delete('unit_id');
    expect(url.toString()).toBe(ids['rr-property'].link);
  });

  test('a review page lands on the property page reviews', async ({ request }) => {
    const { status, to } = await where(request, 'rr-review');
    expect(status).toBe(301);
    expect(to).toBe(ids['rr-property'].link + '#reviews');
  });

  test('a unit or review with no published property goes to the properties list', async ({ request }) => {
    for (const slug of ['rr-unit-lonely', 'rr-unit-hidden', 'rr-review-lonely', 'rr-review-hidden']) {
      const { status, to } = await where(request, slug);
      expect(status, slug).toBe(302);
      expect(to, slug).toBe(ids.archive);
    }
  });

  test('the unit details opened from the redirect show on the property page', async ({ page }) => {
    await page.goto(ids['rr-unit'].link);
    expect(new URL(page.url()).searchParams.get('unit_id')).toBe(String(ids['rr-unit'].id));
  });
});
