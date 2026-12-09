<?php
/**
 * A plain "type anything" search box for every page of the site.
 *
 * It sends the same request as the Where box in Advanced Search (the typed words
 * in "s", and post_type=property), so the same words give the same results. Every
 * page gets a round search button that floats in a corner and opens the box in a
 * popup. It is switched on or off, and its corner chosen, under Settings > Active
 * Enhancements; add_filter( 'sl_esf_show_site_search', '__return_false' ) still
 * switches it off whatever the setting says. The [hiraste_simple_search] shortcode
 * puts a box straight into a page.
 */
if ( ! defined( 'ABSPATH' ) ) exit;

class SL_ESF_Site_Search {

	/** @var int Boxes printed on this page; gives each its own field id. */
	private static $count = 0;

	/** @var bool Whether the search button and popup have been printed on this page. */
	private static $auto_printed = false;

	/** Where the settings are saved. */
	const OPTION = 'sl_esf_site_search';

	/** The corners the button can sit in. */
	const POSITIONS = [ 'bottom-right', 'bottom-left', 'top-right', 'top-left' ];

	public function __construct() {
		add_action( 'wp_enqueue_scripts', [ $this, 'register_assets' ] );
		add_action( 'wp_footer', [ $this, 'print_automatic_box' ], 1 );
		add_action( 'admin_init', [ $this, 'register_settings' ] );
		add_shortcode( 'hiraste_simple_search', [ $this, 'render_shortcode' ] );
	}

	/**
	 * The saved settings, with the defaults (on, bottom right, 24px from the edges) for anything not saved.
	 *
	 * @return array{enabled:bool,position:string,offset:int}
	 */
	public static function get_settings() {
		$saved = get_option( self::OPTION, null );
		if ( ! is_array( $saved ) ) {
			$saved = [ 'enabled' => '1' ];
		}
		return self::sanitize_settings( $saved );
	}

	/**
	 * Cleans what the settings form sends. A box left unticked sends nothing, so "enabled" missing means off.
	 */
	public static function sanitize_settings( $value ) {
		$value    = is_array( $value ) ? $value : [];
		$position = isset( $value['position'] ) && is_string( $value['position'] ) ? sanitize_key( $value['position'] ) : '';
		$offset   = isset( $value['offset'] ) && is_numeric( $value['offset'] ) ? (int) $value['offset'] : 24;

		return [
			'enabled'  => ! empty( $value['enabled'] ),
			'position' => in_array( $position, self::POSITIONS, true ) ? $position : 'bottom-right',
			'offset'   => max( 0, min( 200, $offset ) ),
		];
	}

	public function register_settings() {
		register_setting(
			self::OPTION,
			self::OPTION,
			[
				'type'              => 'array',
				'sanitize_callback' => [ __CLASS__, 'sanitize_settings' ],
			]
		);
	}

	/**
	 * The settings form on Settings > Active Enhancements.
	 */
	public static function render_settings_form() {
		$settings = self::get_settings();
		$name     = self::OPTION;
		$labels   = [
			'bottom-right' => __( 'Bottom right', 'blueworx-hiraste-enhancements' ),
			'bottom-left'  => __( 'Bottom left', 'blueworx-hiraste-enhancements' ),
			'top-right'    => __( 'Top right', 'blueworx-hiraste-enhancements' ),
			'top-left'     => __( 'Top left', 'blueworx-hiraste-enhancements' ),
		];
		?>
		<h2><?php echo esc_html__( 'Simple Search', 'blueworx-hiraste-enhancements' ); ?></h2>
		<form method="post" action="options.php" id="sl-esf-site-search-settings">
			<?php settings_fields( self::OPTION ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php echo esc_html__( 'Search button', 'blueworx-hiraste-enhancements' ); ?></th>
					<td>
						<label>
							<input type="checkbox" id="sl-esf-site-search-enabled" name="<?php echo esc_attr( $name ); ?>[enabled]" value="1" <?php checked( $settings['enabled'] ); ?> />
							<?php echo esc_html__( 'Show a round search button on every page. It opens the Simple Search box in a popup.', 'blueworx-hiraste-enhancements' ); ?>
						</label>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="sl-esf-site-search-position"><?php echo esc_html__( 'Position', 'blueworx-hiraste-enhancements' ); ?></label></th>
					<td>
						<select id="sl-esf-site-search-position" name="<?php echo esc_attr( $name ); ?>[position]">
							<?php foreach ( $labels as $key => $label ) : ?>
								<option value="<?php echo esc_attr( $key ); ?>" <?php selected( $settings['position'], $key ); ?>><?php echo esc_html( $label ); ?></option>
							<?php endforeach; ?>
						</select>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="sl-esf-site-search-offset"><?php echo esc_html__( 'Distance from the edge', 'blueworx-hiraste-enhancements' ); ?></label></th>
					<td>
						<input type="number" id="sl-esf-site-search-offset" class="small-text" min="0" max="200" step="1" name="<?php echo esc_attr( $name ); ?>[offset]" value="<?php echo esc_attr( (string) $settings['offset'] ); ?>" /> px
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>
		<?php
	}

	public function register_assets() {
		// The site's named colours and fonts, from the one file that defines them.
		$deps = wp_style_is( 'sl-esf-theme-names', 'registered' ) ? [ 'sl-esf-theme-names' ] : [];
		wp_register_style( 'sl-esf-site-search', SL_ESF_PLUGIN_URL . 'assets/sl-esf-site-search.css', $deps, SL_ESF_VERSION );
		wp_register_script( 'sl-esf-site-search', SL_ESF_PLUGIN_URL . 'assets/sl-esf-site-search.js', [], SL_ESF_VERSION, true );

		// Registered always, loaded where the box can appear: every front-end page.
		if ( $this->automatic_box_allowed() ) {
			wp_enqueue_style( 'sl-esf-site-search' );
			wp_enqueue_script( 'sl-esf-site-search' );
		}
	}

	public function render_shortcode( $atts = [] ) {
		$atts = shortcode_atts(
			[
				'placeholder' => __( 'Search properties and places', 'blueworx-hiraste-enhancements' ),
				'button'      => __( 'Search', 'blueworx-hiraste-enhancements' ),
				'action'      => '',
			],
			$atts,
			'hiraste_simple_search'
		);

		wp_enqueue_style( 'sl-esf-site-search' );
		wp_enqueue_script( 'sl-esf-site-search' );

		return self::render( $atts['placeholder'], $atts['button'], $atts['action'] );
	}

	/**
	 * The floating search button and the popup it opens, at the foot of the page. The button stays
	 * hidden until the script that opens the popup has loaded.
	 */
	public function print_automatic_box() {
		if ( self::$auto_printed || ! $this->automatic_box_allowed() ) {
			return;
		}

		self::$auto_printed = true;
		$settings = self::get_settings();
		?>
		<button type="button" class="sl-esf-search-fab sl-esf-search-fab--<?php echo esc_attr( $settings['position'] ); ?>" style="--sl-esf-search-offset: <?php echo esc_attr( (string) $settings['offset'] ); ?>px;" aria-haspopup="dialog" aria-controls="sl-esf-search-pop" aria-expanded="false" aria-label="<?php echo esc_attr__( 'Search', 'blueworx-hiraste-enhancements' ); ?>" data-sl-esf-search-open hidden>
			<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5 21 21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
		</button>
		<dialog id="sl-esf-search-pop" class="sl-esf-search-pop" aria-modal="true" aria-labelledby="sl-esf-search-pop-title">
			<div class="sl-esf-search-pop__panel">
				<div class="sl-esf-search-pop__head">
					<h2 id="sl-esf-search-pop-title" class="sl-esf-search-pop__title"><?php echo esc_html__( 'Search', 'blueworx-hiraste-enhancements' ); ?></h2>
					<button type="button" class="sl-esf-search-pop__close" aria-label="<?php echo esc_attr__( 'Close search', 'blueworx-hiraste-enhancements' ); ?>" data-sl-esf-search-close>
						<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
					</button>
				</div>
				<?php echo self::render(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?>
			</div>
		</dialog>
		<?php
	}

	private function automatic_box_allowed() {
		if ( is_admin() || is_feed() || is_embed() || is_customize_preview() ) {
			return false;
		}

		// The Elementor editor and its preview frame draw their own page chrome.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Reads a flag only.
		if ( isset( $_GET['elementor-preview'] ) || ( isset( $_GET['action'] ) && 'elementor' === $_GET['action'] ) ) {
			return false;
		}

		// The setting decides; the filter can still switch the button on or off over it.
		return (bool) apply_filters( 'sl_esf_show_site_search', self::get_settings()['enabled'] );
	}

	/**
	 * Where the box sends the search: the site's search by default. A custom results page (the same
	 * address as the Form Action of Advanced Search) can be set with the shortcode's action="/results/"
	 * or the sl_esf_site_search_action filter. The address is read the way WordPress reads Advanced
	 * Search's Form Action (esc_url), with one fixed rule and no guessing: with a scheme (https://...)
	 * or "//" it is used as given; starting with "/", "?" or "#" it is on this site; a name ending in
	 * .php is a file on this site; anything else is a host name (search.example.com/find/ opens that
	 * site, and so does results/). A page on this site is written with a leading "/".
	 */
	private static function get_action_url( $action = '' ) {
		// The filter sets the automatic box's address; a shortcode's own action="" comes first.
		$action = trim( (string) $action );
		if ( $action === '' ) {
			$action = trim( (string) apply_filters( 'sl_esf_site_search_action', '' ) );
		}

		if ( $action === '' ) {
			return home_url( '/' );
		}

		if ( preg_match( '#^([a-z][a-z0-9+.-]*:|//)#i', $action ) ) {
			return $action;
		}

		if ( 0 === strpos( $action, '?' ) || 0 === strpos( $action, '#' ) ) {
			return home_url( '/' ) . $action;
		}

		// The same test esc_url() uses to keep an address on this site instead of adding http://.
		if ( 0 === strpos( $action, '/' ) || preg_match( '/^[a-z0-9-]+?\.php/i', $action ) ) {
			return home_url( '/' . ltrim( $action, '/' ) );
		}

		return 'http://' . $action;
	}

	/**
	 * The address the form goes to (without a query string) and the hidden fields it sends. The site's
	 * search needs post_type=property. A custom results page is a normal page, and post_type=property
	 * would make WordPress look for a property there (a 404), so it gets none. A browser drops the action
	 * address's own query string when it sends a GET form (/?page_id=42 would lose page_id), so each of
	 * its values is sent as a hidden field instead.
	 *
	 * @return array{0:string,1:array<int,array{0:string,1:string}>} Address, and name/value pairs.
	 */
	private static function get_action_parts( $action = '' ) {
		$full     = self::get_action_url( $action );
		$query    = (string) wp_parse_url( $full, PHP_URL_QUERY );
		$fragment = (string) wp_parse_url( $full, PHP_URL_FRAGMENT );
		$url      = (string) preg_replace( '/[?#].*$/s', '', $full );

		if ( home_url( '/' ) === $url && $query === '' ) {
			return [ $url . ( $fragment !== '' ? '#' . $fragment : '' ), [ [ 'post_type', 'property' ] ] ];
		}

		// Each name=value pair as written, so repeated names (tag=a&tag=b) and names with dots stay as they are.
		$pairs = [];
		foreach ( explode( '&', $query ) as $part ) {
			if ( $part === '' ) {
				continue;
			}
			$bits    = explode( '=', $part, 2 );
			$pairs[] = [ urldecode( $bits[0] ), urldecode( $bits[1] ?? '' ) ];
		}

		return [ $url . ( $fragment !== '' ? '#' . $fragment : '' ), $pairs ];
	}

	/**
	 * The box. A plain GET form to the site's search, limited to properties.
	 */
	public static function render( $placeholder = '', $button = '', $action = '' ) {
		self::$count++;

		$id = 'sl-esf-site-search-' . self::$count;
		if ( $placeholder === '' ) {
			$placeholder = __( 'Search properties and places', 'blueworx-hiraste-enhancements' );
		}
		if ( $button === '' ) {
			$button = __( 'Search', 'blueworx-hiraste-enhancements' );
		}
		[ $action_url, $hidden ] = self::get_action_parts( $action );
		$value = function_exists( 'sl_esf_get_search_text' ) ? sl_esf_get_search_text() : '';

		ob_start();
		?>
		<div class="sl-esf-site-search">
			<form class="sl-esf-site-search__form" role="search" method="get" action="<?php echo esc_url( $action_url ); ?>" data-sl-esf-site-search>
				<?php foreach ( $hidden as $pair ) : ?>
					<input type="hidden" name="<?php echo esc_attr( $pair[0] ); ?>" value="<?php echo esc_attr( $pair[1] ); ?>" />
				<?php endforeach; ?>
				<label class="sl-esf-site-search__label" for="<?php echo esc_attr( $id ); ?>"><?php echo esc_html__( 'Search', 'blueworx-hiraste-enhancements' ); ?></label>
				<input type="search" id="<?php echo esc_attr( $id ); ?>" class="sl-esf-site-search__input" name="s"
					   value="<?php echo esc_attr( $value ); ?>"
					   placeholder="<?php echo esc_attr( $placeholder ); ?>" />
				<button type="submit" class="sl-esf-site-search__button"><?php echo esc_html( $button ); ?></button>
			</form>
		</div>
		<?php
		return (string) ob_get_clean();
	}
}
