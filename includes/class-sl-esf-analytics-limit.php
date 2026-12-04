<?php
/**
 * Keeps Site Kit's Google Analytics / Search Console reports from holding the server.
 *
 * Why this exists: Site Kit fetches its dashboard reports (users, pages, channels, countries, search
 * queries) through its own copy of Guzzle, and sets no timeout on it, so a call to Google waits for as
 * long as Google takes. The server's 5-minute limit counts only time spent running PHP, not time spent
 * waiting, so it never stopped them. Cloudways saw these requests take 3 to 8 minutes each.
 *
 * What it does: Site Kit lets a plugin change that client's settings (the `googlesitekit_http_client_config`
 * filter). We give every Google call a short timeout, and give one Site Kit request in the REST API a
 * single shared time budget, so a report that needs several calls still ends well inside 30 seconds.
 * The report then shows Site Kit's usual "could not load" message instead of holding a server worker.
 *
 * Needs Site Kit 1.177.0 or newer: that is the version that added the filter. On an older Site Kit this
 * does nothing, so an administrator is told (see `render_old_site_kit_notice`).
 *
 * The longest a request can take: the budget below, plus one pause by Site Kit's retry code (it waits and
 * tries again when Google answers 429 or 5xx; nine seconds at the very most), plus WordPress's own start-up.
 * Once the budget is spent the next call fails at once, which ends the retrying.
 */

if ( ! defined( 'ABSPATH' ) ) exit;

final class SL_ESF_Analytics_Limit {

	/** The first Site Kit version with the `googlesitekit_http_client_config` filter. */
	const MIN_SITE_KIT_VERSION = '1.177.0';

	/** Seconds one Site Kit request may spend waiting on Google in total. */
	const REQUEST_LIMIT = 15;

	/** Seconds a single call to Google may take. */
	const CALL_LIMIT = 12;

	/** Seconds to wait for Google to answer at all. */
	const CONNECT_LIMIT = 5;

	/** When this Site Kit request must be finished by (microtime), or null outside a Site Kit request. */
	private static $deadline = null;

	/** The Site Kit request that started the clock, so only it stops it. */
	private static $clock_owner = null;

	public function __construct() {
		add_filter( 'googlesitekit_http_client_config', [ $this, 'limit_client' ], 99 );
		add_filter( 'rest_pre_dispatch', [ $this, 'start_clock' ], 0, 3 );
		add_filter( 'rest_post_dispatch', [ $this, 'stop_clock' ], 99, 3 );
		add_filter( 'http_request_args', [ $this, 'limit_wordpress_call' ], 99, 2 );
		add_action( 'admin_notices', [ $this, 'render_old_site_kit_notice' ] );
	}

	/**
	 * Starts the shared time budget when a Site Kit REST request begins.
	 */
	public function start_clock( $result, $server = null, $request = null ) {
		if ( null === self::$deadline && $request instanceof WP_REST_Request && 0 === strpos( $request->get_route(), '/google-site-kit/' ) ) {
			self::$deadline    = microtime( true ) + self::REQUEST_LIMIT;
			self::$clock_owner = $request;
		}

		return $result;
	}

	/**
	 * Ends the budget when that same request finishes, so later calls on the page (a preloaded route, then
	 * anything else) are not held to what was left of it.
	 */
	public function stop_clock( $response, $server = null, $request = null ) {
		if ( null !== self::$clock_owner && $request === self::$clock_owner ) {
			self::$deadline    = null;
			self::$clock_owner = null;
		}

		return $response;
	}

	/**
	 * Site Kit's Google client: a timeout on every call, and the shared budget on top.
	 */
	public function limit_client( $config ) {
		if ( ! is_array( $config ) ) {
			return $config;
		}

		$config['timeout']         = self::CALL_LIMIT;
		$config['connect_timeout'] = self::CONNECT_LIMIT;

		// The handler is Guzzle's stack of steps every request goes through. A step added here sees the
		// final options of each call, including ones a Site Kit module sets for itself.
		if ( isset( $config['handler'] ) && is_object( $config['handler'] ) && method_exists( $config['handler'], 'push' ) ) {
			$config['handler']->push( [ $this, 'limit_call_step' ], 'sl_esf_analytics_limit' );
		}

		return $config;
	}

	/**
	 * One step in Guzzle's stack: shortens the call's timeouts to what is left of the budget.
	 */
	public function limit_call_step( $next ) {
		return function ( $request, array $options ) use ( $next ) {
			$options['timeout']         = self::time_allowed( isset( $options['timeout'] ) ? $options['timeout'] : 0, 0.001 );
			$options['connect_timeout'] = min( $options['timeout'], self::CONNECT_LIMIT );

			return $next( $request, $options );
		};
	}

	/**
	 * Site Kit's calls to Google through WordPress's own HTTP functions (its sign-in service): the same
	 * budget. Only calls to Google's own addresses, never another plugin's call made while a Site Kit
	 * request is running.
	 */
	public function limit_wordpress_call( $args, $url = '' ) {
		if ( null !== self::$deadline && is_array( $args ) && self::is_google_address( $url ) ) {
			$args['timeout'] = self::time_allowed( isset( $args['timeout'] ) ? $args['timeout'] : 0, 0.5 );
		}

		return $args;
	}

	/**
	 * Tells an administrator when Site Kit is too old for the limit to work.
	 */
	public function render_old_site_kit_notice() {
		if ( ! defined( 'GOOGLESITEKIT_VERSION' ) || ! current_user_can( 'manage_options' ) ) {
			return;
		}

		if ( version_compare( (string) GOOGLESITEKIT_VERSION, self::MIN_SITE_KIT_VERSION, '>=' ) ) {
			return;
		}

		printf(
			'<div class="notice notice-warning"><p>%s</p></div>',
			esc_html(
				sprintf(
					/* translators: 1: installed Site Kit version, 2: oldest version the time limit works with. */
					__( 'Site Kit %1$s is too old for the Hiraste time limit on analytics reports, so they can still hold the server for minutes. Update Site Kit to %2$s or newer.', 'blueworx-hiraste-enhancements' ),
					(string) GOOGLESITEKIT_VERSION,
					self::MIN_SITE_KIT_VERSION
				)
			)
		);
	}

	private static function is_google_address( $url ) {
		$host = wp_parse_url( (string) $url, PHP_URL_HOST );

		return is_string( $host ) && (bool) preg_match( '/(^|\.)(google\.com|googleapis\.com|withgoogle\.com)$/i', $host );
	}

	/**
	 * Seconds one call may take: what it asked for, the single-call limit and what is left of the budget,
	 * whichever is least. Never zero, which Guzzle and cURL read as "wait for ever".
	 */
	private static function time_allowed( $asked, $least ) {
		$cap   = (float) self::CALL_LIMIT;
		$asked = is_numeric( $asked ) ? (float) $asked : 0.0;
		if ( $asked > 0 ) {
			$cap = min( $cap, $asked );
		}

		if ( null !== self::$deadline ) {
			$cap = min( $cap, self::$deadline - microtime( true ) );
		}

		return max( $least, $cap );
	}
}
