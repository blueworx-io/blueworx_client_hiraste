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
		add_action( 'wp_body_open', [ $this, 'print_automatic_box' ] );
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
	 * or the sl_esf_site_search_action filter. A path starting with "/" is on this site.
	 */
	private static function get_action_url( $action = '' ) {
		$action = trim( (string) apply_filters( 'sl_esf_site_search_action', $action ) );

		if ( $action === '' ) {
			return home_url( '/' );
		}

		return 0 === strpos( $action, '/' ) && 0 !== strpos( $action, '//' ) ? home_url( $action ) : $action;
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
		$action_url = self::get_action_url( $action );
		$value = function_exists( 'sl_esf_get_search_text' ) ? sl_esf_get_search_text() : '';

		ob_start();
		?>
		<div class="sl-esf-site-search">
			<form class="sl-esf-site-search__form" role="search" method="get" action="<?php echo esc_url( $action_url ); ?>" data-sl-esf-site-search>
				<input type="hidden" name="post_type" value="property" />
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
