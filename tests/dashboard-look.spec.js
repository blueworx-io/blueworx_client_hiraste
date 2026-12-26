// The customer dashboard in Hirasté's look: the heart on Favourites, the teal active tab, the cards in a grid, and the
// stylesheet only on the dashboard page.
//
// The test site has neither SureCart nor the BlueWorx theme, so each run adds a small set-up plugin of its own: a page
// recorded as SureCart's dashboard holding a copy of the theme's dashboard markup (with the theme's icon size and its
// site-wide <main> rule that used to squeeze the cards), and an ordinary page to compare with. Both go again afterwards.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-dashboard-look-set-up.php');
const TEAL = 'rgb(37, 90, 107)';

const SET_UP = `<?php
// On a test site that does run the BlueWorx theme, keep its own dashboard out of the way of this copy.
add_filter( 'option_blueworx_feature_store_pages', function () { return '0'; } );
add_shortcode( 'sl_esf_test_dashboard', function () {
	$icon = function ( $name ) { return '<i class="bw-icon" data-lucide="' . $name . '" aria-hidden="true"></i>'; };
	$quick = function ( $key, $label, $icon_name ) use ( $icon ) {
		return '<a class="bw-card blueworx-store__quick" data-test-quick="' . $key . '" href="?view=' . $key . '"><span class="blueworx-store__quick-icon">' . $icon( $icon_name ) . '</span><span class="blueworx-store__quick-title">' . $label . '</span><span class="blueworx-store__quick-lede">Words.</span></a>';
	};
	return '<div class="bw-admin bw-page blueworx-store"><div class="blueworx-store__shell">'
		. '<aside class="blueworx-store__side"><nav class="bw-secnav blueworx-store__nav">'
		. '<a class="bw-secnav__item is-active" data-test-nav="dashboard" href="?view=dashboard"><span class="blueworx-store__navlabel">' . $icon( 'layout-dashboard' ) . 'Dashboard</span></a>'
		. '<a class="bw-secnav__item" data-test-nav="favourites" href="?view=favourites"><span class="blueworx-store__navlabel">' . $icon( 'heart' ) . 'Favourites</span></a>'
		. '</nav></aside>'
		. '<div class="blueworx-store__main"><main class="bw-panels"><div class="blueworx-store__panel" data-view="dashboard"><div class="blueworx-store__quicks">'
		. $quick( 'favourites', 'Favourites', 'heart' ) . $quick( 'orders', 'Orders', 'shopping-cart' ) . $quick( 'profile', 'Profile', 'users' )
		. '</div></div></main></div></div></div>';
} );
add_action( 'wp_head', function () {
	// The theme's colour and spacing steps (its standard 4px scale), the design system's icon box and the theme's rule for every <main>.
	echo '<style>:root{--color-primary:#255a6b;--color-on-primary:#ffffff;--space-2:8px;--space-3:12px;--space-4:16px;--space-6:24px;--space-8:32px}.bw-icon{display:inline-flex;width:16px;height:16px}.blueworx-store__shell{display:flex}.blueworx-store__main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}.blueworx-store__quicks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}:where(main){max-width:1280px;margin:0 auto}</style>';
} );
// The theme serves the dashboard as a page of its own, with nothing around it; so does this copy.
add_action( 'template_redirect', function () {
	if ( ! is_page( [ 'sl-dash-look', 'sl-dash-other' ] ) ) {
		return;
	}
	echo '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">';
	wp_head();
	echo '</head><body>' . do_shortcode( '[sl_esf_test_dashboard]' );
	wp_footer();
	echo '</body></html>';
	exit;
}, 99 );
add_action( 'init', function () {
	if ( isset( $_GET['sl_esf_dash_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => 'page', 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_dash_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		$saved = get_option( 'sl_esf_dash_original' );
		if ( is_array( $saved ) && $saved['had'] ) {
			update_option( 'surecart_dashboard_page_id', $saved['value'] );
		} elseif ( is_array( $saved ) ) {
			delete_option( 'surecart_dashboard_page_id' );
		}
		delete_option( 'sl_esf_dash_original' );
		exit( 'cleaned' );
	}
	if ( false === get_option( 'sl_esf_dash_original' ) ) {
		$had = false !== get_option( 'surecart_dashboard_page_id', false );
		update_option( 'sl_esf_dash_original', [ 'had' => $had, 'value' => get_option( 'surecart_dashboard_page_id' ) ] );
		$dash = wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Dash look', 'post_name' => 'sl-dash-look', 'post_content' => '[sl_esf_test_dashboard]', 'meta_input' => [ '_sl_esf_dash_fixture' => '1' ] ] );
		wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Dash other', 'post_name' => 'sl-dash-other', 'post_content' => '[sl_esf_test_dashboard]', 'meta_input' => [ '_sl_esf_dash_fixture' => '1' ] ] );
		update_option( 'surecart_dashboard_page_id', $dash );
	}
}, 20 );
`;

test.describe.serial('Customer dashboard look', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_dash_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  const heart = (el) => {
    const cs = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return {
      mask: cs.maskImage || cs.webkitMaskImage,
      fill: cs.backgroundColor,
      colour: cs.color,
      width: Math.round(box.width),
      height: Math.round(box.height),
    };
  };

  test('Favourites has a heart in the nav and on its card, the size of the icons beside it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?pagename=sl-dash-look');
    await expect(page.locator('link#sl-esf-dashboard-css')).toHaveCount(1);

    const nav = await page.locator('[data-test-nav="favourites"] .bw-icon').evaluate(heart);
    expect(nav.mask).toContain('svg');
    expect(nav.fill).toBe(nav.colour);
    const navBeside = await page.locator('[data-test-nav="dashboard"] .bw-icon').boundingBox();
    expect([nav.width, nav.height]).toEqual([Math.round(navBeside.width), Math.round(navBeside.height)]);

    const card = await page.locator('[data-test-quick="favourites"] .bw-icon').evaluate(heart);
    expect(card.mask).toContain('svg');
    expect(card.fill).toBe(card.colour);
    const cardBeside = await page.locator('[data-test-quick="orders"] .bw-icon').boundingBox();
    expect([card.width, card.height]).toEqual([Math.round(cardBeside.width), Math.round(cardBeside.height)]);
  });

  test('the page you are on is teal with white words', async ({ page }) => {
    await page.goto('/?pagename=sl-dash-look');
    const active = await page.locator('[data-test-nav="dashboard"]').evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.backgroundColor, cs.color];
    });
    expect(active).toEqual([TEAL, 'rgb(255, 255, 255)']);
  });

  test('the cards sit side by side across the width, not in one narrow column', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?pagename=sl-dash-look');
    const boxes = await page.locator('.blueworx-store__quick').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    expect(boxes).toHaveLength(3);
    expect(Math.round(boxes[1].top)).toBe(Math.round(boxes[0].top));
    expect(boxes[1].left).toBeGreaterThan(boxes[0].right);
    const main = await page.locator('main.bw-panels').boundingBox();
    const shellMain = await page.locator('.blueworx-store__main').boundingBox();
    expect(Math.round(main.width)).toBe(Math.round(shellMain.width));
  });

  test('the stylesheet is not loaded on other pages', async ({ page }) => {
    await page.goto('/?pagename=sl-dash-other');
    await expect(page.locator('.blueworx-store')).toHaveCount(1);
    await expect(page.locator('link#sl-esf-dashboard-css')).toHaveCount(0);
  });
});
