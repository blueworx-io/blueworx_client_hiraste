// The customer dashboard page shows no site header and no search strip above it: the dashboard has its own side menu
// with a way back home. Every other page keeps both.
//
// The test site has no Spectra header, so a small set-up plugin prints one the way Spectra does (a <header> with
// Spectra's class, on wp_body_open) and makes a page recorded as SureCart's dashboard, plus an ordinary page to compare
// with. Both pages, the option and the set-up plugin go again afterwards.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-dashboard-header-set-up.php');

const SET_UP = `<?php
add_action( 'wp_body_open', function () {
	echo '<header class="spectra-header-template spectra-header-1" id="sl-esf-test-spectra-header">Site header</header>';
}, 5 );
add_action( 'init', function () {
	if ( isset( $_GET['sl_esf_dash_header_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => 'page', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_dash_header_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		$saved = get_option( 'sl_esf_dash_header_original' );
		if ( is_array( $saved ) && $saved['had'] ) {
			update_option( 'surecart_dashboard_page_id', $saved['value'] );
		} elseif ( is_array( $saved ) ) {
			delete_option( 'surecart_dashboard_page_id' );
		}
		delete_option( 'sl_esf_dash_header_original' );
		exit( 'cleaned' );
	}
	if ( false === get_option( 'sl_esf_dash_header_original' ) ) {
		$had = false !== get_option( 'surecart_dashboard_page_id', false );
		update_option( 'sl_esf_dash_header_original', [ 'had' => $had, 'value' => get_option( 'surecart_dashboard_page_id' ) ] );
		$dash = wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Dash header', 'post_name' => 'sl-dash-header', 'post_content' => 'Your account', 'meta_input' => [ '_sl_esf_dash_header_fixture' => '1' ] ] );
		wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Dash header other', 'post_name' => 'sl-dash-header-other', 'post_content' => 'Another page', 'meta_input' => [ '_sl_esf_dash_header_fixture' => '1' ] ] );
		update_option( 'surecart_dashboard_page_id', $dash );
	}
}, 20 );
`;

test.describe.serial('Customer dashboard header', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_dash_header_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('the dashboard page shows no site header and no search strip', async ({ page }) => {
    await page.goto('/sl-dash-header/');
    await expect(page.getByText('Your account')).toBeVisible();
    await expect(page.locator('#sl-esf-test-spectra-header')).toBeHidden();
    await expect(page.locator('.sl-esf-site-search')).toHaveCount(0);
  });

  test('other pages keep the site header and the search strip', async ({ page }) => {
    await page.goto('/sl-dash-header-other/');
    await expect(page.locator('#sl-esf-test-spectra-header')).toBeVisible();
    await expect(page.locator('.sl-esf-site-search')).toHaveCount(1);
  });
});
