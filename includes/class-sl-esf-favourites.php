<?php
/**
 * Property favourites.
 *
 * Stores favourited post IDs in the ACF "favourites" field on the user and
 * exposes a [favourite_button] shortcode that toggles them via admin-ajax.
 */

if ( ! defined( 'ABSPATH' ) ) exit;

final class SL_ESF_Favourites {

	const FIELD        = 'favourites';
	const AJAX_ACTION  = 'sl_toggle_favourite';
	const NONCE_ACTION = 'sl_toggle_favourite_nonce';
	const DEFAULT_ICON = 'https://res.cloudinary.com/dwzmujon3/images/v1773774517/WordPress/Icon-5/Icon-5.svg?_i=AA';

	public function __construct() {
		// The original Code Snippet still defines these; stand aside until it is switched off.
		if ( function_exists( 'sl_toggle_favourite' ) || shortcode_exists( 'favourite_button' ) ) {
			add_action( 'admin_notices', [ $this, 'render_snippet_conflict_notice' ] );
			return;
		}

		add_action( 'wp_enqueue_scripts', [ $this, 'register_assets' ] );
		add_action( 'wp_ajax_' . self::AJAX_ACTION, [ $this, 'toggle_favourite' ] );
		add_action( 'wp_ajax_nopriv_' . self::AJAX_ACTION, [ $this, 'toggle_favourite' ] );
		add_shortcode( 'favourite_button', [ $this, 'render_button' ] );
		add_shortcode( 'hiraste_favourites', [ __CLASS__, 'render_list' ] );
		// The theme defines its dashboard views after plugins load, so look for it once everything has.
		add_action( 'init', [ $this, 'maybe_add_dashboard_view' ], 1 );
	}

	/**
	 * Adds a Favourites tab to the theme's customer dashboard, straight after the Dashboard one.
	 */
	public function maybe_add_dashboard_view() {
		if ( function_exists( 'blueworx_store_views' ) ) {
			add_filter( 'blueworx_store_views', [ $this, 'add_dashboard_view' ] );
		}
	}

	public function add_dashboard_view( $views ) {
		$views = is_array( $views ) ? $views : [];
		$view  = [
			'key'       => 'favourites',
			'label'     => __( 'Favourites', 'blueworx-hiraste-enhancements' ),
			'title'     => __( 'Your favourites', 'blueworx-hiraste-enhancements' ),
			'lede'      => __( 'The properties you have saved.', 'blueworx-hiraste-enhancements' ),
			'icon'      => 'heart',
			'where'     => 'both',
			'blocks'    => [],
			'shortcode' => 'hiraste_favourites',
		];

		$out      = [];
		$inserted = false;
		foreach ( $views as $existing ) {
			if ( is_array( $existing ) && isset( $existing['key'] ) && 'favourites' === $existing['key'] ) {
				continue;
			}
			$out[] = $existing;
			if ( ! $inserted && is_array( $existing ) && isset( $existing['key'] ) && 'dashboard' === $existing['key'] ) {
				$out[]    = $view;
				$inserted = true;
			}
		}
		if ( ! $inserted ) {
			array_unshift( $out, $view );
		}

		return $out;
	}

	/**
	 * The signed-in visitor's saved properties as cards, newest saved first. Used by the shortcode, the block and the
	 * dashboard tab. Each card's heart removes it from the list (see the script).
	 */
	public static function render_list( $atts = [], $content = '' ): string {
		wp_enqueue_style( 'sl-esf-property-cards' );
		wp_enqueue_style( 'sl-esf-favourites' );
		wp_enqueue_script( 'sl-esf-favourites' );

		if ( ! is_user_logged_in() ) {
			return '<div class="sl-esf-favourites"><p class="sl-esf-favourites__signin">'
				. esc_html__( 'Sign in to see your saved properties.', 'blueworx-hiraste-enhancements' )
				. ' <a href="' . esc_url( wp_login_url() ) . '">'
				. esc_html__( 'Sign in', 'blueworx-hiraste-enhancements' ) . '</a></p></div>';
		}

		// This list is personal: ask page caches not to store the page it is on.
		if ( function_exists( 'sl_esf_keep_page_out_of_cache' ) ) {
			sl_esf_keep_page_out_of_cache();
		}

		$cards = '';
		$saved = array_reverse( self::get_user_favourites( get_current_user_id() ) );
		SL_ESF_Property_Templates::prime_amenity_icons( array_map( 'absint', $saved ) );
		foreach ( $saved as $post_id ) {
			if ( 'property' !== get_post_type( $post_id ) || 'publish' !== get_post_status( $post_id ) ) {
				continue;
			}
			$cards .= '<div class="sl-esf-results__item">' . SL_ESF_Property_Templates::render_card( (int) $post_id ) . '</div>';
		}

		$empty = '<p class="sl-esf-favourites__empty"' . ( '' === $cards ? '' : ' hidden' ) . '>'
			. esc_html__( 'Nothing saved yet. Press the heart on any property to save it.', 'blueworx-hiraste-enhancements' )
			. ' <a href="' . esc_url( home_url( '/properties/' ) ) . '">' . esc_html__( 'Find a property', 'blueworx-hiraste-enhancements' ) . '</a></p>';

		// The results class gives the cards the same grid as the built-in results page.
		return '<div class="sl-esf-favourites sl-esf-results--built-in" data-sl-favourites>'
			. ( '' === $cards ? '' : '<div class="sl-esf-results__grid">' . $cards . '</div>' )
			. $empty . '</div>';
	}

	public function render_snippet_conflict_notice() {
		if ( ! current_user_can( 'manage_options' ) ) return;
		?>
		<div class="notice notice-warning">
			<p><?php echo esc_html__( 'Favourites are now built into the Hiraste Travel plugin. Deactivate the "Create Favourites Button" code snippets so the plugin version can take over.', 'blueworx-hiraste-enhancements' ); ?></p>
		</div>
		<?php
	}

	public function register_assets() {
		wp_register_style(
			'sl-esf-favourites',
			SL_ESF_PLUGIN_URL . 'assets/sl-esf-favourites.css',
			[],
			SL_ESF_VERSION
		);
		wp_register_script(
			'sl-esf-favourites',
			SL_ESF_PLUGIN_URL . 'assets/sl-esf-favourites.js',
			[],
			SL_ESF_VERSION,
			true
		);
		wp_localize_script( 'sl-esf-favourites', 'slEsfFavourites', [
			'ajaxUrl'     => admin_url( 'admin-ajax.php' ),
			'action'      => self::AJAX_ACTION,
			'loggedIn'    => is_user_logged_in(),
			// The page that was pressed on is added by the script, so cached pages send people back to themselves.
			'loginUrl'    => apply_filters( 'sl_esf_favourites_login_url', wp_login_url() ),
			// While SureDash's portal is active, keep the old "please log in" notice. Filterable.
			'sendToSignIn' => (bool) apply_filters( 'sl_esf_favourites_send_to_sign_in', ! self::suredash_active() ),
			'loginNotice' => __( 'Please log in to save favourites.', 'blueworx-hiraste-enhancements' ),
			'errorNotice' => __( 'Something went wrong.', 'blueworx-hiraste-enhancements' ),
		] );
	}

	/**
	 * Whether SureDash is running. The plugin file is read from the active plugins list; the constants and classes are extra signals. The filter above has the last word.
	 */
	private static function suredash_active(): bool {
		$file = 'suredash/suredash.php';
		if ( in_array( $file, (array) get_option( 'active_plugins', array() ), true ) ) {
			return true;
		}
		if ( is_multisite() && isset( ( (array) get_site_option( 'active_sitewide_plugins', array() ) )[ $file ] ) ) {
			return true;
		}
		return defined( 'SUREDASHBOARD_VER' ) || defined( 'SUREDASHBOARD_FILE' ) || defined( 'SUREDASH_VER' )
			|| class_exists( 'SureDashboard\Loader' ) || class_exists( 'SureDashboard\Core\Loader' );
	}

	public static function get_user_favourites( $user_id ) {
		return sl_esf_field( self::FIELD, $user_id, 'user' );
	}

	public static function is_favourited( $user_id, $post_id ) {
		return in_array( (int) $post_id, self::get_user_favourites( $user_id ), true );
	}

	public function toggle_favourite() {
		check_ajax_referer( self::NONCE_ACTION, 'nonce' );

		if ( ! is_user_logged_in() ) {
			wp_send_json_error( [ 'message' => __( 'You must be logged in.', 'blueworx-hiraste-enhancements' ) ], 401 );
		}

		$user_id = get_current_user_id();
		$post_id = isset( $_POST['post_id'] ) ? absint( $_POST['post_id'] ) : 0;

		if ( ! $post_id || get_post_status( $post_id ) === false ) {
			wp_send_json_error( [ 'message' => __( 'Invalid post.', 'blueworx-hiraste-enhancements' ) ], 400 );
		}

		$favourites = self::get_user_favourites( $user_id );

		if ( in_array( $post_id, $favourites, true ) ) {
			$favourites    = array_values( array_diff( $favourites, [ $post_id ] ) );
			$is_favourited = false;
		} else {
			$favourites[]  = $post_id;
			$favourites    = array_values( array_unique( $favourites ) );
			$is_favourited = true;
		}

		// Saved as a list of ID strings, the way ACF kept it.
		update_user_meta( $user_id, self::FIELD, $favourites );

		wp_send_json_success( [ 'is_favourited' => $is_favourited ] );
	}

	/**
	 * Usage: [favourite_button] or [favourite_button post_id="123" icon="https://..."]
	 */
	public function render_button( $atts ) {
		$atts = shortcode_atts( [
			'post_id' => get_the_ID(),
			'icon'    => self::DEFAULT_ICON,
			'label'   => '',
		], $atts, 'favourite_button' );

		$post_id = absint( $atts['post_id'] );
		if ( ! $post_id ) {
			return '';
		}

		wp_enqueue_style( 'sl-esf-favourites' );
		wp_enqueue_script( 'sl-esf-favourites' );

		$is_favourited = is_user_logged_in() && self::is_favourited( get_current_user_id(), $post_id );

		return sprintf(
			'<button type="button" class="sl-favourite-btn%1$s" data-post-id="%2$s" data-nonce="%3$s" aria-pressed="%4$s" aria-label="%5$s"><img src="%6$s" alt="" /></button>',
			$is_favourited ? ' is-active' : '',
			esc_attr( $post_id ),
			esc_attr( wp_create_nonce( self::NONCE_ACTION ) ),
			$is_favourited ? 'true' : 'false',
			'' === trim( (string) $atts['label'] )
				? esc_attr__( 'Toggle favourite', 'blueworx-hiraste-enhancements' )
				/* translators: %s is a property name. */
				: esc_attr( sprintf( __( 'Toggle favourite: %s', 'blueworx-hiraste-enhancements' ), $atts['label'] ) ),
			esc_url( $atts['icon'] )
		);
	}
}
