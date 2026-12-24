// SureDash's old portal addresses keep working without it, and WordPress's Register links go to the sign-up page.
//
// The test site uses plain addresses, so where each old path goes is asked of the plugin directly through a small
// set-up plugin, added and taken away by each run.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-old-addresses-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	if ( isset( $_GET['sl_esf_oa_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => 'page', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_oa_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		exit( 'cleaned' );
	}
	if ( isset( $_GET['sl_esf_oa_page'] ) ) {
		$status = 'publish' === $_GET['sl_esf_oa_page'] ? 'publish' : 'draft';
		foreach ( get_posts( [ 'post_type' => 'page', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_oa_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		$id = wp_insert_post( [ 'post_type' => 'page', 'post_status' => $status, 'post_title' => 'Sign up', 'post_name' => 'portal-register', 'meta_input' => [ '_sl_esf_oa_fixture' => '1' ] ] );
		wp_send_json( [ 'link' => get_permalink( $id ) ] );
	}
	if ( isset( $_GET['sl_esf_oa_target'] ) ) {
		wp_send_json( [
			'target'   => SL_ESF_Old_Addresses::target_for( sanitize_text_field( wp_unslash( $_GET['sl_esf_oa_target'] ) ) ),
			'login'    => wp_login_url(),
			'register' => wp_registration_url(),
			'store'    => function_exists( 'blueworx_store_view_url' ),
		] );
	}
}, 120 );
`;

test.describe.serial('Old portal addresses', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_oa_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  const ask = async (request, p) => (await request.get('/?sl_esf_oa_target=' + encodeURIComponent(p))).json();

  test('the sign-in addresses go to the sign-in page', async ({ request }) => {
    for (const p of ['portal-login', 'portal', 'PORTAL-LOGIN']) {
      const out = await ask(request, p.toLowerCase());
      expect(out.target, p).toBe(out.login);
    }
  });

  test('favourites goes to the dashboard tab only when the theme has one', async ({ request }) => {
    const out = await ask(request, 'portal/favourites');
    if (out.store) expect(out.target).toContain('favourites');
    else expect(out.target).toBe('');
  });

  test('other addresses are left alone', async ({ request }) => {
    for (const p of ['', 'about-us', 'portal/other', 'portal-login/extra']) {
      expect((await ask(request, p)).target, p).toBe('');
    }
  });

  test('Register links go to the sign-up page once it is published', async ({ request }) => {
    await request.get('/?sl_esf_oa_page=draft');
    let out = await ask(request, 'x');
    expect(out.register).toContain('wp-login.php?action=register');
    const { link } = await (await request.get('/?sl_esf_oa_page=publish')).json();
    out = await ask(request, 'x');
    expect(out.register).toBe(link);
  });
});
