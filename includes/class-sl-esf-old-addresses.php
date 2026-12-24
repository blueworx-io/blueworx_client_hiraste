<?php
/**
 * SureDash's old portal addresses keep working once SureDash is gone: /portal-login/ goes to the sign-in page and
 * /portal/favourites/ to the Favourites tab of the dashboard. Each one is sent on only when nothing else answers it
 * (the page would be "not found"), so while SureDash is still on it keeps its own pages.
 *
 * The sign-up page keeps SureDash's address, /portal-register/, as a normal page holding the sign-up form. WordPress's
 * own "Register" links point at it once it exists.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Old_Addresses {

	const SIGN_UP_SLUG = 'portal-register';

	public function __construct() {
		add_action( 'template_redirect', array( $this, 'redirect' ), 1 );
		add_filter( 'register_url', array( $this, 'register_url' ) );
	}

	public function redirect(): void {
		if ( ! is_404() ) {
			return;
		}

		$target = self::target_for( self::request_path() );
		if ( '' !== $target ) {
			wp_safe_redirect( $target, 301 );
			exit;
		}
	}

	/**
	 * Where an old address goes, or '' to leave it alone.
	 *
	 * @param string $path The request path without the site's own path, slashes trimmed.
	 */
	public static function target_for( string $path ): string {
		switch ( $path ) {
			case 'portal-login':
			case 'portal':
				return wp_login_url();
			case 'portal/favourites':
				return function_exists( 'blueworx_store_view_url' ) ? (string) blueworx_store_view_url( 'favourites' ) : '';
			case 'portal-register':
				return wp_registration_url();
		}
		return '';
	}

	/**
	 * The sign-up page, once it exists and is published.
	 *
	 * @param string $url WordPress's registration address.
	 */
	public function register_url( $url ) {
		$page = get_page_by_path( self::SIGN_UP_SLUG );
		if ( $page instanceof WP_Post && 'publish' === $page->post_status ) {
			return get_permalink( $page );
		}
		return $url;
	}

	private static function request_path(): string {
		$path = (string) wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '', PHP_URL_PATH ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Only compared with fixed paths.
		$home = (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH );
		if ( '' !== $home && 0 === strpos( $path, $home ) ) {
			$path = substr( $path, strlen( $home ) );
		}
		return strtolower( trim( $path, '/' ) );
	}
}
