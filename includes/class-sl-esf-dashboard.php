<?php
/**
 * The customer dashboard in Hirasté's look.
 *
 * The theme draws SureCart's customer dashboard page with its own admin-style design. On that page only, this adds
 * assets/sl-esf-dashboard.css, which gives it Hirasté's fonts, colours and square corners, lays the shortcut cards out
 * in a grid and draws the heart for the Favourites view.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Loads the dashboard stylesheet on the customer dashboard page.
 */
final class SL_ESF_Dashboard {

	const HANDLE = 'sl-esf-dashboard';

	/** The theme's stylesheet for the dashboard, which ours must come after. */
	const THEME_HANDLE = 'blueworx-store';

	public function __construct() {
		// After the theme has registered its own dashboard stylesheet (default priority).
		add_action( 'wp_enqueue_scripts', array( $this, 'enqueue_assets' ), 20 );
	}

	/**
	 * Whether this request is the customer dashboard page: the page SureCart records as its dashboard.
	 *
	 * @return bool
	 */
	public static function is_dashboard_page() {
		$page_id = (int) get_option( 'surecart_dashboard_page_id', 0 );
		$is      = $page_id > 0 && is_singular() && (int) get_queried_object_id() === $page_id;
		return (bool) apply_filters( 'sl_esf_is_dashboard_page', $is );
	}

	public function enqueue_assets() {
		if ( ! self::is_dashboard_page() ) {
			return;
		}
		$deps = wp_style_is( self::THEME_HANDLE, 'registered' ) ? array( self::THEME_HANDLE ) : array();
		wp_enqueue_style( self::HANDLE, SL_ESF_PLUGIN_URL . 'assets/sl-esf-dashboard.css', $deps, SL_ESF_VERSION );
	}
}
