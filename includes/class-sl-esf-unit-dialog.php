<?php
/**
 * The unit details dialog: a public REST route for one unit's details, and the dialog and script printed
 * in the footer of pages that drew a unit card.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Unit_Dialog {

	public static function init(): void {
		add_action( 'rest_api_init', array( __CLASS__, 'register_route' ) );
		add_action( 'wp_footer', array( __CLASS__, 'print_dialog' ), 5 );
	}

	public static function register_route(): void {
		register_rest_route(
			'sl-esf/v1',
			'/unit/(?P<id>\d+)',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => array( __CLASS__, 'get_unit' ),
			)
		);
	}

	/**
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function get_unit( WP_REST_Request $request ) {
		$id = absint( $request['id'] );
		if ( ! $id || 'unit' !== get_post_type( $id ) || 'publish' !== get_post_status( $id ) ) {
			return new WP_Error( 'sl_esf_unit_not_found', __( 'Unit not found.', 'blueworx-hiraste-enhancements' ), array( 'status' => 404 ) );
		}

		return rest_ensure_response( array( 'html' => SL_ESF_Property_Sections::unit_details( $id ) ) );
	}

	public static function print_dialog(): void {
		if ( ! SL_ESF_Property_Sections::$unit_cards_drawn ) {
			return;
		}

		wp_enqueue_script( 'sl-esf-unit-dialog', SL_ESF_PLUGIN_URL . 'assets/sl-esf-unit-dialog.js', array(), SL_ESF_VERSION, true );

		printf(
			'<dialog class="sl-esf-unit-dialog" data-sl-esf-unit-dialog data-sl-esf-rest="%1$s" aria-label="%2$s"><div class="sl-esf-unit-dialog__inner"><button type="button" class="sl-esf-unit-dialog__close" data-sl-esf-unit-close>%3$s</button><div class="sl-esf-unit-dialog__body" data-sl-esf-unit-body data-loading="%4$s" data-failed="%5$s"></div></div></dialog>',
			esc_attr( rest_url( 'sl-esf/v1/unit/' ) ),
			esc_attr__( 'Unit details', 'blueworx-hiraste-enhancements' ),
			esc_html__( 'Close', 'blueworx-hiraste-enhancements' ),
			esc_attr__( 'Loading…', 'blueworx-hiraste-enhancements' ),
			esc_attr__( 'Sorry, this unit could not be loaded.', 'blueworx-hiraste-enhancements' )
		);
	}
}

SL_ESF_Unit_Dialog::init();
