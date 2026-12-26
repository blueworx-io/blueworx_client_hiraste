<?php
/**
 * A plain "type anything" search box on every page of the site.
 *
 * It sends the same request as the Where box in Advanced Search (the typed words
 * in "s", and post_type=property), so the same words give the same results. It is
 * printed at the top of every page through wp_body_open; the [hiraste_simple_search]
 * shortcode puts one anywhere else. The automatic box can be switched off with
 * add_filter( 'sl_esf_show_site_search', '__return_false' ).
 */
if ( ! defined( 'ABSPATH' ) ) exit;

class SL_ESF_Site_Search {

	/** @var int Boxes printed on this page; gives each its own field id. */
	private static $count = 0;

	/** @var bool Whether the automatic box has been printed on this page. */
	private static $auto_printed = false;

	public function __construct() {
		add_action( 'wp_enqueue_scripts', [ $this, 'register_assets' ] );
		// Early, so the strip comes before the site header, as on live.
		add_action( 'wp_body_open', [ $this, 'print_automatic_box' ], 1 );
		// Themes that never call wp_body_open still get the box, at the foot of the page.
		add_action( 'wp_footer', [ $this, 'print_automatic_box_fallback' ], 1 );
		add_shortcode( 'hiraste_simple_search', [ $this, 'render_shortcode' ] );
	}

	public function register_assets() {
		wp_register_style( 'sl-esf-site-search', SL_ESF_PLUGIN_URL . 'assets/sl-esf-site-search.css', [], SL_ESF_VERSION );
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

	public function print_automatic_box() {
		if ( self::$auto_printed || ! $this->automatic_box_allowed() ) {
			return;
		}

		self::$auto_printed = true;
		echo self::render(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
	}

	public function print_automatic_box_fallback() {
		if ( did_action( 'wp_body_open' ) ) {
			return;
		}

		$this->print_automatic_box();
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

		return (bool) apply_filters( 'sl_esf_show_site_search', true );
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
