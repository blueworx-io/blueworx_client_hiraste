<?php
/**
 * Property map.
 *
 * An ad-free OpenStreetMap of a property, with its name, area and a Get
 * directions link. Shown three ways:
 *  - [property_map] on the property page;
 *  - under each search result card, slid open by its "View on map" link;
 *  - "View on map" on a property page scrolls to that page's map.
 *
 * The coordinates come from the property's existing Google Maps link, so
 * nothing new needs filling in. The Map location box on the property edit
 * screen can override them and sets the area line under the map.
 */

if ( ! defined( 'ABSPATH' ) ) exit;

final class SL_ESF_Property_Map {

	const META_LAT     = '_sl_esf_map_lat';
	const META_LNG     = '_sl_esf_map_lng';
	const META_AREA    = '_sl_esf_map_area';
	const META_FOUND   = '_sl_esf_map_found';
	const META_TRIED   = '_sl_esf_map_tried';
	const SAVE_LOOKUPS = 2;
	const NONCE_ACTION = 'sl_esf_map_location';
	const ZOOM         = 14;
	const CRON_HOOK    = 'sl_esf_resolve_map_location';

	/** @var array<int,bool> Properties whose lookup runs when this request ends. */
	private static $shutdown_queue = [];
	private static $shutdown_hooked = false;

	public function __construct() {
		add_action( 'wp_enqueue_scripts', [ $this, 'register_assets' ] );
		add_shortcode( 'property_map', [ $this, 'render_shortcode' ] );
		add_action( 'add_meta_boxes_property', [ $this, 'add_meta_box' ] );
		add_action( 'save_post_property', [ $this, 'save_meta_box' ], 10, 2 );
		// After ACF has saved the property's fields (it does so on save_post), so a new link is seen.
		add_action( 'save_post', [ $this, 'look_up_after_save' ], 99, 2 );
		add_action( self::CRON_HOOK, [ __CLASS__, 'resolve_in_background' ] );
		add_action( 'template_redirect', [ $this, 'buffer_map_pages' ], 0 );
	}

	/**
	 * Front-end pages are held in an output buffer until they are built, so a
	 * card that finds its map still pending can still send no-store headers.
	 * Without it the page head has usually been sent by then. Every page is
	 * buffered, not only property pages, because the results widget can sit on
	 * any Elementor page and the page is not known to hold it beforehand.
	 */
	public function buffer_map_pages() {
		if ( is_admin() || is_feed() || is_robots() || is_embed() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return;
		}
		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) {
			return;
		}

		if ( apply_filters( 'sl_esf_buffer_map_page', true ) ) {
			ob_start();
		}
	}

	public function register_assets() {
		wp_register_style(
			'sl-esf-leaflet',
			SL_ESF_PLUGIN_URL . 'assets/vendor/leaflet/leaflet.css',
			[],
			'1.9.4'
		);
		wp_register_script(
			'sl-esf-leaflet',
			SL_ESF_PLUGIN_URL . 'assets/vendor/leaflet/leaflet.js',
			[],
			'1.9.4',
			true
		);
		wp_register_style(
			'sl-esf-property-map',
			SL_ESF_PLUGIN_URL . 'assets/sl-esf-property-map.css',
			[ 'sl-esf-leaflet' ],
			SL_ESF_VERSION
		);
		wp_register_script(
			'sl-esf-property-map',
			SL_ESF_PLUGIN_URL . 'assets/sl-esf-property-map.js',
			[ 'sl-esf-leaflet' ],
			SL_ESF_VERSION,
			true
		);
		wp_localize_script( 'sl-esf-property-map', 'slEsfPropertyMap', [
			'zoom'       => self::ZOOM,
			'markerIcon' => SL_ESF_PLUGIN_URL . 'assets/images/map-marker.svg',
		] );
	}

	/**
	 * Usage: [property_map] or [property_map post_id="123"]
	 */
	public function render_shortcode( $atts ) {
		$atts = shortcode_atts( [
			'post_id' => get_the_ID(),
		], $atts, 'property_map' );

		return self::render( absint( $atts['post_id'] ) );
	}

	/**
	 * The map panel for a property, or '' when it has no location.
	 * A collapsible panel starts closed and opens from the card's "View on map".
	 */
	public static function render( $post_id, $collapsible = false ) {
		$location = self::get_location( $post_id );
		if ( ! $location ) {
			return '';
		}

		wp_enqueue_style( 'sl-esf-property-map' );
		wp_enqueue_script( 'sl-esf-property-map' );

		$title = get_the_title( $post_id );
		$directions_url = add_query_arg(
			[
				'api'         => 1,
				'destination' => $location['lat'] . ',' . $location['lng'],
			],
			'https://www.google.com/maps/dir/'
		);
		$icons = SL_ESF_PLUGIN_URL . 'assets/images/';

		ob_start();
		?>
		<div class="sl-esf-map<?php echo $collapsible ? ' sl-esf-map--collapsible' : ''; ?>"<?php echo $collapsible ? ' hidden' : ''; ?> data-sl-esf-map data-lat="<?php echo esc_attr( $location['lat'] ); ?>" data-lng="<?php echo esc_attr( $location['lng'] ); ?>" data-title="<?php echo esc_attr( $title ); ?>">
			<div class="sl-esf-map__preview">
				<div class="sl-esf-map__canvas" role="region" aria-label="<?php echo esc_attr( sprintf( /* translators: %s is a property name. */ __( 'Map of %s', 'blueworx-hiraste-enhancements' ), $title ) ); ?>"></div>
				<button type="button" class="sl-esf-map__expand" data-sl-esf-map-expand aria-label="<?php esc_attr_e( 'Full screen map', 'blueworx-hiraste-enhancements' ); ?>">
					<img src="<?php echo esc_url( $icons . 'map-expand.svg' ); ?>" width="44" height="44" alt="" />
				</button>
				<div class="sl-esf-map__zoom">
					<img src="<?php echo esc_url( $icons . 'map-zoom.svg' ); ?>" width="44" height="88" alt="" />
					<button type="button" class="sl-esf-map__zoom-in" data-sl-esf-map-zoom="1" aria-label="<?php esc_attr_e( 'Zoom in', 'blueworx-hiraste-enhancements' ); ?>"></button>
					<button type="button" class="sl-esf-map__zoom-out" data-sl-esf-map-zoom="-1" aria-label="<?php esc_attr_e( 'Zoom out', 'blueworx-hiraste-enhancements' ); ?>"></button>
				</div>
				<div class="sl-esf-map__attribution">
					&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> <?php esc_html_e( 'contributors', 'blueworx-hiraste-enhancements' ); ?>
				</div>
			</div>
			<div class="sl-esf-map__info">
				<div class="sl-esf-map__place">
					<p class="sl-esf-map__title"><?php echo esc_html( $title ); ?></p>
					<?php if ( $location['area'] !== '' ) : ?>
						<p class="sl-esf-map__area"><?php echo esc_html( $location['area'] ); ?></p>
					<?php endif; ?>
				</div>
				<a class="sl-esf-map__directions" href="<?php echo esc_url( $directions_url ); ?>" target="_blank" rel="noopener">
					<?php esc_html_e( 'Get directions', 'blueworx-hiraste-enhancements' ); ?>
					<img src="<?php echo esc_url( $icons . 'map-directions-arrow.svg' ); ?>" width="14.2803" height="14.2803" alt="" />
				</a>
			</div>
		</div>
		<?php
		return trim( ob_get_clean() );
	}

	/**
	 * Lat, lng and area line for a property, or null when it has no location.
	 */
	public static function get_location( $post_id ) {
		if ( ! $post_id || get_post_type( $post_id ) !== 'property' ) {
			return null;
		}

		$lat = get_post_meta( $post_id, self::META_LAT, true );
		$lng = get_post_meta( $post_id, self::META_LNG, true );

		if ( ! self::is_coordinate_pair( $lat, $lng ) ) {
			$found = self::find_from_google_link( $post_id );
			if ( ! $found ) {
				return null;
			}
			list( $lat, $lng ) = $found;
		}

		$area = trim( (string) get_post_meta( $post_id, self::META_AREA, true ) );
		if ( $area === '' ) {
			$destinations = get_the_terms( $post_id, 'destinations' );
			if ( is_array( $destinations ) ) {
				$area = implode( ', ', wp_list_pluck( $destinations, 'name' ) );
			}
		}

		return [
			'lat'  => (float) $lat,
			'lng'  => (float) $lng,
			'area' => $area,
		];
	}

	/**
	 * Coordinates read from the property's Google Maps link, remembered against
	 * that link so a changed link is looked up again. Short links are followed
	 * once to where they point, which holds the coordinates.
	 *
	 * Following a link is a web request to Google. While a page is being built
	 * (search results show twelve of these cards) that would hold the whole page
	 * up, so there it is left to a background job and the card simply has no map
	 * until it has run. $allow_remote is true only in the background job and on
	 * the property edit screen.
	 */
	private static function find_from_google_link( $post_id, $allow_remote = false ) {
		$link = self::get_google_link( $post_id );
		if ( $link === '' ) {
			return null;
		}

		$found = get_post_meta( $post_id, self::META_FOUND, true );
		if ( is_array( $found ) && isset( $found['link'] ) && $found['link'] === $link ) {
			return isset( $found['lat'], $found['lng'] ) ? [ $found['lat'], $found['lng'] ] : null;
		}

		$coords = self::parse_coordinates( $link );
		if ( ! $coords && preg_match( '#^https?://(maps\.app\.goo\.gl|goo\.gl/maps)/#i', $link ) ) {
			$retry_key = 'sl_esf_map_retry_' . $post_id;
			$retry_after = (int) get_transient( $retry_key );
			if ( $retry_after ) {
				// Waiting to try again: this page has no map yet either.
				if ( ! $allow_remote ) {
					self::keep_page_out_of_cache();
				} elseif ( ! wp_next_scheduled( self::CRON_HOOK, [ $post_id ] ) ) {
					// A queued job ran during the wait: set up the retry it would have made.
					// Markers saved by older versions held 1, not a time: wait a full hour for those.
					$retry_at = $retry_after > time() ? $retry_after : time() + HOUR_IN_SECONDS;
					wp_schedule_single_event( $retry_at + MINUTE_IN_SECONDS, self::CRON_HOOK, [ $post_id ] );
				}
				return null;
			}

			if ( ! $allow_remote ) {
				// This page has no map yet, so page caches must not keep it once the lookup has run.
				self::keep_page_out_of_cache();
				self::queue_lookup( $post_id );
				return null;
			}

			$response = wp_remote_head( $link, [ 'redirection' => 0, 'timeout' => 5 ] );
			if ( is_wp_error( $response ) ) {
				// Google could not be reached: try again later rather than on every page view.
				set_transient( $retry_key, time() + HOUR_IN_SECONDS, HOUR_IN_SECONDS );
				// Try again by itself once the wait is over, so it does not depend on a page view.
				if ( ! wp_next_scheduled( self::CRON_HOOK, [ $post_id ] ) ) {
					wp_schedule_single_event( time() + HOUR_IN_SECONDS + MINUTE_IN_SECONDS, self::CRON_HOOK, [ $post_id ] );
				}
				return null;
			}
			$coords = self::parse_coordinates( rawurldecode( (string) wp_remote_retrieve_header( $response, 'location' ) ) );
		}

		update_post_meta( $post_id, self::META_FOUND, $coords
			? [ 'link' => $link, 'lat' => $coords[0], 'lng' => $coords[1] ]
			: [ 'link' => $link ]
		);

		return $coords;
	}

	/**
	 * Asks page caches not to store the page being built: plugin caches through
	 * DONOTCACHEPAGE, and CDNs or server caches through no-store headers.
	 */
	private static function keep_page_out_of_cache() {
		if ( ! defined( 'DONOTCACHEPAGE' ) ) {
			define( 'DONOTCACHEPAGE', true );
		}
		if ( ! headers_sent() ) {
			nocache_headers();
		}
	}

	/**
	 * Queues the background lookup. Where WordPress cannot run scheduled jobs
	 * (WP-Cron switched off, or the event could not be saved), the lookup runs
	 * when the request ends instead, after the page has been sent.
	 */
	private static function queue_lookup( $post_id ) {
		$cron_off = defined( 'DISABLE_WP_CRON' ) && DISABLE_WP_CRON;

		$next = wp_next_scheduled( self::CRON_HOOK, [ $post_id ] );
		if ( $next ) {
			// A job that is long overdue means WordPress cannot run its scheduled jobs here.
			$scheduled = $next > time() - 5 * MINUTE_IN_SECONDS;
		} else {
			$scheduled = wp_schedule_single_event( time(), self::CRON_HOOK, [ $post_id ] ) === true;
		}

		if ( $scheduled && ! $cron_off ) {
			return;
		}

		self::$shutdown_queue[ $post_id ] = true;
		if ( ! self::$shutdown_hooked ) {
			self::$shutdown_hooked = true;
			add_action( 'shutdown', [ __CLASS__, 'run_queued_lookups' ], 100 );
		}
	}

	/**
	 * End of request: hand the finished page to the visitor, then look up the
	 * queued links (at most two, so one request never holds a worker for long).
	 */
	public static function run_queued_lookups() {
		$ids = array_slice( array_keys( self::$shutdown_queue ), 0, 2 );
		self::$shutdown_queue = [];
		if ( ! $ids ) {
			return;
		}

		// Only where the visitor's connection can be closed first. Elsewhere the lookup
		// would hold the page open, so those sites rely on WP-Cron, or on the property
		// being opened or saved in the editor, which looks the link up too.
		if ( function_exists( 'fastcgi_finish_request' ) ) {
			fastcgi_finish_request();
		} elseif ( function_exists( 'litespeed_finish_request' ) ) {
			litespeed_finish_request();
		} else {
			return;
		}

		foreach ( $ids as $post_id ) {
			self::resolve_in_background( $post_id );
		}
	}

	/**
	 * Background job: look up the coordinates a short link points to.
	 */
	public static function resolve_in_background( $post_id ) {
		$post_id = absint( $post_id );
		if ( $post_id && self::needs_lookup( $post_id ) ) {
			$found = self::find_from_google_link( $post_id, true );

			if ( $found ) {
				// Lets page caches drop the pages that were saved without this map.
				clean_post_cache( $post_id );
				do_action( 'sl_esf_map_location_found', $post_id );
			}
		}
	}

	/**
	 * Only a public property with no hand-entered coordinates still needs its
	 * link looked up. Anything else is left alone, with no retry.
	 */
	private static function needs_lookup( $post_id ) {
		if ( get_post_type( $post_id ) !== 'property' || get_post_status( $post_id ) !== 'publish' ) {
			return false;
		}

		return ! self::is_coordinate_pair(
			get_post_meta( $post_id, self::META_LAT, true ),
			get_post_meta( $post_id, self::META_LNG, true )
		);
	}

	/**
	 * The first Google Maps link saved anywhere on the property.
	 */
	private static function get_google_link( $post_id ) {
		foreach ( get_post_meta( $post_id ) as $key => $values ) {
			if ( strpos( $key, '_' ) === 0 ) {
				continue;
			}
			foreach ( $values as $value ) {
				if ( is_string( $value ) && preg_match( '#^https?://(maps\.app\.goo\.gl/|goo\.gl/maps/|(www\.)?google\.[a-z.]+/maps)\S*$#i', trim( $value ) ) ) {
					return trim( $value );
				}
			}
		}

		return '';
	}

	private static function parse_coordinates( $url ) {
		$patterns = [
			'#!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)#',            // Place pin.
			'#@(-?\d+\.\d+),(-?\d+\.\d+)#',                 // Map view.
			'#(?:search/|[?&](?:q|query|ll)=)(-?\d+\.\d+),\+?\s*(-?\d+\.\d+)#', // Dropped pin or search.
		];

		foreach ( $patterns as $pattern ) {
			if ( preg_match( $pattern, $url, $match ) && self::is_coordinate_pair( $match[1], $match[2] ) ) {
				return [ (float) $match[1], (float) $match[2] ];
			}
		}

		return null;
	}

	private static function is_coordinate_pair( $lat, $lng ) {
		return is_numeric( $lat ) && is_numeric( $lng )
			&& abs( (float) $lat ) <= 90 && abs( (float) $lng ) <= 180
			&& ! ( (float) $lat === 0.0 && (float) $lng === 0.0 );
	}

	public function add_meta_box() {
		add_meta_box(
			'sl-esf-map-location',
			__( 'Map location', 'blueworx-hiraste-enhancements' ),
			[ $this, 'render_meta_box' ],
			'property',
			'side'
		);
	}

	public function render_meta_box( $post ) {
		wp_nonce_field( self::NONCE_ACTION, 'sl_esf_map_nonce' );

		$found = self::find_from_google_link( $post->ID, true );
		$fields = [
			self::META_AREA => [
				'label'       => __( 'Area shown under the map', 'blueworx-hiraste-enhancements' ),
				'placeholder' => __( 'e.g. Lizard peninsula, Cornwall', 'blueworx-hiraste-enhancements' ),
			],
			self::META_LAT  => [
				'label'       => __( 'Latitude', 'blueworx-hiraste-enhancements' ),
				'placeholder' => $found ? (string) $found[0] : '',
			],
			self::META_LNG  => [
				'label'       => __( 'Longitude', 'blueworx-hiraste-enhancements' ),
				'placeholder' => $found ? (string) $found[1] : '',
			],
		];
		?>
		<p><?php echo $found
			? esc_html__( 'The pin is taken from the Google Maps link. Fill in latitude and longitude only to move it.', 'blueworx-hiraste-enhancements' )
			: esc_html__( 'No Google Maps link with a location was found, so no map shows. Add the link, or fill in latitude and longitude.', 'blueworx-hiraste-enhancements' ); ?></p>
		<?php foreach ( $fields as $key => $field ) : ?>
			<p>
				<label for="<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $field['label'] ); ?></label>
				<input type="text" class="widefat" id="<?php echo esc_attr( $key ); ?>" name="<?php echo esc_attr( $key ); ?>" value="<?php echo esc_attr( get_post_meta( $post->ID, $key, true ) ); ?>" placeholder="<?php echo esc_attr( $field['placeholder'] ); ?>" />
			</p>
		<?php endforeach; ?>
		<p class="description"><?php esc_html_e( 'Area is left blank? The destination is shown instead.', 'blueworx-hiraste-enhancements' ); ?></p>
		<?php
	}

	/**
	 * The editor is waiting on the save anyway, so look a new or changed Google
	 * Maps link up now rather than on a visitor's page.
	 */
	public function look_up_after_save( $post_id, $post ) {
		if ( ! $post instanceof WP_Post || 'property' !== $post->post_type || 'publish' !== $post->post_status ) {
			return;
		}
		if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) || wp_doing_cron() || ( defined( 'WP_IMPORTING' ) && WP_IMPORTING ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) || ! self::needs_lookup( $post_id ) ) {
			return;
		}

		// Only a link nobody has tried yet is looked up here. One that was already looked up,
		// or that failed because Google was unreachable, is left to the retry that is queued
		// for it, so saving again (or bulk editing) never waits on Google again.
		$link = self::get_google_link( $post_id );
		if ( $link === '' || get_post_meta( $post_id, self::META_TRIED, true ) === $link ) {
			return;
		}
		$found = get_post_meta( $post_id, self::META_FOUND, true );
		if ( is_array( $found ) && isset( $found['link'] ) && $found['link'] === $link ) {
			return;
		}

		// One save can run this twice (block editor) and a bulk edit runs it for many
		// properties, so a request makes only a couple of attempts.
		static $attempts = 0;
		if ( $attempts >= self::SAVE_LOOKUPS ) {
			return;
		}
		$attempts++;

		update_post_meta( $post_id, self::META_TRIED, $link );
		// A changed link deserves a fresh try, not the wait left over from an old failure.
		delete_transient( 'sl_esf_map_retry_' . $post_id );
		self::resolve_in_background( $post_id );
	}

	public function save_meta_box( $post_id, $post ) {
		if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		if ( ! isset( $_POST['sl_esf_map_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['sl_esf_map_nonce'] ) ), self::NONCE_ACTION ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		foreach ( [ self::META_AREA, self::META_LAT, self::META_LNG ] as $key ) {
			$value = isset( $_POST[ $key ] ) ? trim( sanitize_text_field( wp_unslash( $_POST[ $key ] ) ) ) : '';
			if ( $key !== self::META_AREA && $value !== '' && ! is_numeric( $value ) ) {
				$value = '';
			}

			if ( $value === '' ) {
				delete_post_meta( $post_id, $key );
			} else {
				update_post_meta( $post_id, $key, $value );
			}
		}
	}
}
