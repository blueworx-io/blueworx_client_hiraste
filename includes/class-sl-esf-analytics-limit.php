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
 * Site Kit's retry code waits and tries a call again when Google answers 500 or 503, or says a quota is
 * used up (reason rateLimitExceeded, usually with a 403 or 429). Each retry waits longer (see RETRY_PAUSES).
 * An answer whose pause would not fit in what is left of the budget ends the report instead of starting
 * the pause: a 500 or 503 as a time-out, a quota answer as that same quota error (status, reason and
 * message), because Site Kit reads it to hold the browser off for ten minutes. So no pause starts after the
 * budget, and a request takes the budget and WordPress's own start-up: well under 30 seconds.
 *
 * Needs Site Kit 1.177.0 or newer: that is the version that added the filter. On an older Site Kit this
 * does nothing, so an administrator is told (see `render_old_site_kit_notice`).
 */

if ( ! defined( 'ABSPATH' ) ) exit;

final class SL_ESF_Analytics_Limit {

	/** The first Site Kit version with the `googlesitekit_http_client_config` filter. */
	const MIN_SITE_KIT_VERSION = '1.177.0';

	/** Seconds one Site Kit request may spend waiting on Google in total. */
	const REQUEST_LIMIT = 15;

	/** Seconds a single call to Google may take. */
	const CALL_LIMIT = 12;

	/**
	 * The longest pause Site Kit's retry code takes before the first, second and third retry of a call.
	 * Its pauses grow (1 second, then times 2 give or take a half each time) and each carries up to half
	 * as much again: 1.5, then 3.75, then 9.4 seconds. After the third retry it does not ask again.
	 */
	const RETRY_PAUSES = [ 1.5, 3.75, 9.4 ];

	/**
	 * Seconds a PageSpeed Insights audit may take: Google's own limit for one. An audit of a large page
	 * takes longer than a report, and Site Kit asks for one only when someone opens its Speed panel.
	 */
	const PAGESPEED_LIMIT = 120;

	/** PageSpeed Insights' address. Its audits are not held to the report limits. */
	const PAGESPEED_HOST = 'pagespeedonline.googleapis.com';

	/** Seconds to wait for Google to answer at all. */
	const CONNECT_LIMIT = 5;

	/** Site Kit's sign-in service. */
	const PROXY_URL = 'https://sitekit.withgoogle.com';

	/** When this Site Kit request must be finished by (microtime), or null outside a Site Kit request. */
	private static $deadline = null;

	/** The Site Kit request that started the clock, so only it stops it. */
	private static $clock_owner = null;

	/** How many retryable answers each call has had in this Site Kit request. */
	private static $answers_seen = [];

	public function __construct() {
		add_filter( 'googlesitekit_http_client_config', [ $this, 'limit_client' ], 99 );
		// Around the route's own code inside WordPress's dispatch: these run for every route that is run,
		// including one a page runs inside itself (Site Kit's preload) and one that fails.
		add_filter( 'rest_request_before_callbacks', [ $this, 'start_clock' ], 0, 3 );
		add_filter( 'rest_request_after_callbacks', [ $this, 'stop_clock' ], 99, 3 );
		add_filter( 'http_request_args', [ $this, 'limit_wordpress_call' ], 99, 2 );
		add_action( 'admin_notices', [ $this, 'render_old_site_kit_notice' ] );
	}

	/**
	 * Starts the shared time budget when a Site Kit REST route is about to run.
	 */
	public function start_clock( $response, $handler = null, $request = null ) {
		if ( null === self::$deadline && $request instanceof WP_REST_Request && 0 === stripos( $request->get_route(), '/google-site-kit/' ) ) {
			self::$deadline     = microtime( true ) + self::REQUEST_LIMIT;
			self::$clock_owner  = $request;
			self::$answers_seen = [];
		}

		return $response;
	}

	/**
	 * Ends the budget when that same route has run, whether it worked or not, so later calls on the page
	 * (another preloaded route, then anything else) are not held to what was left of it.
	 */
	public function stop_clock( $response, $handler = null, $request = null ) {
		if ( null !== self::$clock_owner && $request === self::$clock_owner ) {
			self::$deadline     = null;
			self::$clock_owner  = null;
			self::$answers_seen = [];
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
	 * One step in Guzzle's stack: shortens the call's timeouts to what is left of the budget, and ends a
	 * report whose retry pause would not fit in what is left. An error thrown from "then" reaches Site Kit
	 * when it waits for the answer.
	 */
	public function limit_call_step( $next ) {
		return function ( $request, array $options ) use ( $next ) {
			// A PageSpeed audit keeps Google's own limit, not the 12 seconds and shared budget of a report.
			if ( self::is_pagespeed_call( $request ) ) {
				$options['timeout']         = self::PAGESPEED_LIMIT;
				$options['connect_timeout'] = self::CONNECT_LIMIT;
				return $next( $request, $options );
			}

			$options['timeout']         = self::time_allowed( isset( $options['timeout'] ) ? $options['timeout'] : 0, 0.001 );
			$options['connect_timeout'] = min( $options['timeout'], self::CONNECT_LIMIT );

			$promise = $next( $request, $options );

			if ( is_object( $promise ) && method_exists( $promise, 'then' ) ) {
				return $promise->then( function ( $response ) use ( $request ) {
					return $this->refuse_late_retry( $response, $request );
				} );
			}

			return $promise;
		};
	}

	/**
	 * Site Kit's retry code pauses before it asks again after some answers. When that pause could not fit
	 * in what is left of the budget, the report ends now, with no pause. A first retry, whose pause is
	 * short, is let through whenever it fits. A late 500 or 503 fails as a timeout would. A late quota
	 * answer ends the report with that same quota error, so Site Kit still holds the browser off.
	 */
	private function refuse_late_retry( $response, $request ) {
		$left = self::time_left();
		if ( null === $left ) {
			return $response;
		}

		$status = is_object( $response ) && method_exists( $response, 'getStatusCode' ) ? (int) $response->getStatusCode() : 0;
		$quota  = $status >= 400 && 500 !== $status && 503 !== $status ? self::quota_reason( $response ) : null;
		$key    = self::call_key( $request );
		if ( 500 !== $status && 503 !== $status && null === $quota ) {
			// An answer Site Kit will not ask again about: the next identical call starts counting afresh.
			unset( self::$answers_seen[ $key ] );
			return $response;
		}

		self::$answers_seen[ $key ] = ( isset( self::$answers_seen[ $key ] ) ? self::$answers_seen[ $key ] : 0 ) + 1;
		$seen = self::$answers_seen[ $key ];

		// After its last retry Site Kit passes the answer on with no pause.
		if ( $seen > count( self::RETRY_PAUSES ) || $left >= self::RETRY_PAUSES[ $seen - 1 ] ) {
			return $response;
		}

		if ( null !== $quota ) {
			$error = self::quota_error( $status, $quota );
			if ( $error ) {
				throw $error;
			}
			return $response;
		}

		$class = '\Google\Site_Kit_Dependencies\GuzzleHttp\Exception\ConnectException';
		if ( class_exists( $class ) ) {
			throw new $class( 'Google answered too late to ask again inside the time limit.', $request );
		}

		return $response;
	}

	/**
	 * The reason and message in a Google answer that Site Kit's retry code asks again about as a quota
	 * (its first error's reason is rateLimitExceeded or userRateLimitExceeded), or null for any other.
	 *
	 * @return array{0:string,1:string}|null Reason and message.
	 */
	private static function quota_reason( $response ) {
		if ( ! is_object( $response ) || ! method_exists( $response, 'getBody' ) ) {
			return null;
		}

		$body = $response->getBody();
		$text = (string) $body;
		if ( is_object( $body ) && method_exists( $body, 'isSeekable' ) && $body->isSeekable() ) {
			$body->rewind();
		}

		$json  = json_decode( $text, true );
		$first = isset( $json['error']['errors'][0] ) && is_array( $json['error']['errors'][0] ) ? $json['error']['errors'][0] : [];
		$reason = isset( $first['reason'] ) ? (string) $first['reason'] : '';
		if ( ! in_array( $reason, [ 'rateLimitExceeded', 'userRateLimitExceeded' ], true ) ) {
			return null;
		}

		$message = isset( $first['message'] ) ? (string) $first['message'] : ( isset( $json['error']['message'] ) ? (string) $json['error']['message'] : $text );
		return [ $reason, $message ];
	}

	/**
	 * The error that ends a report on a late quota answer, as Site Kit would have made it from Google's
	 * answer. Null when Site Kit's error contract is not there to carry it (the answer is then passed on).
	 */
	private static function quota_error( $status, $quota ) {
		if ( ! interface_exists( '\Google\Site_Kit\Core\Contracts\WP_Errorable' ) ) {
			return null;
		}

		require_once __DIR__ . '/class-sl-esf-analytics-quota-error.php';
		return new SL_ESF_Analytics_Quota_Error( $status, $quota[0], $quota[1] );
	}

	/**
	 * Whether a call goes to PageSpeed Insights.
	 */
	private static function is_pagespeed_call( $request ) {
		if ( ! is_object( $request ) || ! method_exists( $request, 'getUri' ) ) {
			return false;
		}

		return 0 === strcasecmp( (string) wp_parse_url( (string) $request->getUri(), PHP_URL_HOST ), self::PAGESPEED_HOST );
	}

	/**
	 * Names a call (method, address and body) so its retries can be counted: Site Kit asks for each
	 * report again with the same request.
	 */
	private static function call_key( $request ) {
		if ( ! is_object( $request ) || ! method_exists( $request, 'getMethod' ) || ! method_exists( $request, 'getUri' ) ) {
			return '';
		}

		$body = method_exists( $request, 'getBody' ) ? (string) $request->getBody() : '';

		return $request->getMethod() . ' ' . (string) $request->getUri() . ' ' . md5( $body );
	}

	/**
	 * Site Kit's calls to its sign-in service through WordPress's own HTTP functions: the same budget.
	 * Only Site Kit's own address, never another plugin's call (Google Maps, say) made while a Site Kit
	 * request is running.
	 */
	public function limit_wordpress_call( $args, $url = '' ) {
		if ( null !== self::$deadline && is_array( $args ) && self::is_site_kit_proxy( $url ) ) {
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

		// Without cURL, Site Kit's client reads Google's answer through PHP streams, whose timeout limits each
		// read rather than the whole answer: a slow answer that keeps arriving is not stopped in time.
		if ( ! function_exists( 'curl_init' ) ) {
			printf(
				'<div class="notice notice-warning"><p>%s</p></div>',
				esc_html__( 'PHP on this server has no cURL, so the Hiraste time limit on Site Kit analytics reports cannot fully work and they can still hold the server for minutes. Ask the host to turn on the PHP cURL extension.', 'blueworx-hiraste-enhancements' )
			);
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

	/**
	 * Whether a URL is on Site Kit's sign-in service: the production address, or the one Site Kit is told
	 * to use (staging, development) with GOOGLESITEKIT_PROXY_URL. Site Kit itself falls back to production
	 * when it does not accept that address, so the same addresses are accepted here and no others.
	 */
	private static function is_site_kit_proxy( $url ) {
		$bases = [ self::PROXY_URL ];
		if ( defined( 'GOOGLESITEKIT_PROXY_URL' ) && is_string( GOOGLESITEKIT_PROXY_URL ) ) {
			$configured = GOOGLESITEKIT_PROXY_URL;
			if (
				in_array( $configured, [ self::PROXY_URL, 'https://site-kit-dev.appspot.com', 'https://site-kit-local.appspot.com' ], true )
				|| preg_match( '#^https://(?:\d{8}t\d{6}-dot-)?site-kit(?:-dev|-local)?(?:\.[a-z]{2}\.r)?\.appspot\.com/?$#', $configured )
				|| ( self::site_kit_accepts_local_proxy() && preg_match( '#^https?://(?:[a-z0-9-]+\.)+local(?::\d+)?/?$#', $configured ) )
			) {
				$bases[] = untrailingslashit( $configured );
			}
		}

		foreach ( $bases as $base ) {
			if ( 0 === stripos( (string) $url, $base . '/' ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Site Kit took proxy addresses on the `.local` domain from 1.190.0; older ones fall back to production.
	 */
	private static function site_kit_accepts_local_proxy() {
		return defined( 'GOOGLESITEKIT_VERSION' ) && version_compare( (string) GOOGLESITEKIT_VERSION, '1.190.0', '>=' );
	}

	/**
	 * Seconds left of this Site Kit request's budget, or null outside one.
	 */
	private static function time_left() {
		return null === self::$deadline ? null : self::$deadline - microtime( true );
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

		$left = self::time_left();
		if ( null !== $left ) {
			$cap = min( $cap, $left );
		}

		return max( $least, $cap );
	}
}
