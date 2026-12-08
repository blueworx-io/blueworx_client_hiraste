<?php
/**
 * The List With Us enquiry form, built in SureForms (the form tool the live site's List With Us and
 * Property Requirements forms already use), so entries are kept in SureForms' Entries screen.
 *
 * The form is made once, the first time an administrator opens the dashboard with SureForms active, and is
 * then left alone: its fields, confirmation message and notification address can be changed in SureForms.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Makes and finds the enquiry form.
 */
final class SL_ESF_List_With_Us_Form {

	/**
	 * The option that remembers the form this plugin made.
	 *
	 * @var string
	 */
	const OPTION = 'sl_esf_list_with_us_form_id';

	/**
	 * Where enquiries are emailed until somebody changes it in SureForms.
	 *
	 * @var string
	 */
	const NOTIFY_TO = 'hello@hiraste.com';

	/**
	 * SureForms' form post type.
	 *
	 * @var string
	 */
	const POST_TYPE = 'sureforms_form';

	/**
	 * Hooks registration.
	 */
	public function __construct() {
		add_action( 'admin_init', array( __CLASS__, 'ensure_form' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'register_route' ) );
		add_filter( 'render_block_srfm/input', array( __CLASS__, 'make_telephone_a_phone_box' ), 10, 2 );
	}

	/**
	 * The telephone is a plain text box to look at, but a phone keeps its number keypad and its saved number:
	 * the box is told it takes a telephone number.
	 *
	 * @param mixed $html  The field's markup.
	 * @param mixed $block The parsed block.
	 * @return mixed
	 */
	public static function make_telephone_a_phone_box( $html, $block = array() ) {
		$classes = is_array( $block ) && is_array( $block['attrs'] ?? null ) ? (string) ( $block['attrs']['className'] ?? '' ) : '';
		if ( ! is_string( $html ) || false === strpos( $classes, 'hiraste-lwu-field--telephone' ) || ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
			return $html;
		}

		$tags = new WP_HTML_Tag_Processor( $html );
		while ( $tags->next_tag( 'input' ) ) {
			if ( 'text' === strtolower( (string) $tags->get_attribute( 'type' ) ) ) {
				$tags->set_attribute( 'inputmode', 'tel' );
				$tags->set_attribute( 'autocomplete', 'tel' );
			}
		}

		return $tags->get_updated_html();
	}

	/**
	 * An administrator's way to get the form back after it was deleted for good: the form is otherwise never made
	 * a second time. Only a form that is gone altogether is made again; one in the Trash or unpublished is left
	 * for the administrator to restore or publish in SureForms.
	 */
	public static function register_route(): void {
		register_rest_route(
			'sl-esf/v1',
			'/list-with-us-form',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'remake_if_gone' ),
					'permission_callback' => static function () {
						return current_user_can( 'manage_options' );
					},
				),
				// What a new form is made of today, so a check can build a fresh form without touching the saved one.
				array(
					'methods'             => 'GET',
					'callback'            => static function (): array {
						return array( 'fields' => self::fields() );
					},
					'permission_callback' => static function () {
						return current_user_can( 'manage_options' );
					},
				),
			)
		);
	}

	/**
	 * Makes the form again if the one made before has been deleted for good.
	 *
	 * @return array{form_id: int, made: bool}
	 */
	public static function remake_if_gone(): array {
		$remembered = (int) get_option( self::OPTION, 0 );
		if ( $remembered > 0 && self::POST_TYPE !== get_post_type( $remembered ) ) {
			delete_option( self::OPTION );

			return array(
				'form_id' => self::ensure_form(),
				'made'    => true,
			);
		}

		return array(
			'form_id' => self::form_id(),
			'made'    => false,
		);
	}

	/**
	 * Whether SureForms is running on this site.
	 *
	 * @return bool
	 */
	public static function is_available(): bool {
		return post_type_exists( self::POST_TYPE ) && shortcode_exists( 'sureforms' );
	}

	/**
	 * The form's ID, or 0 when there is none to show (the form has not been made, or is not published).
	 *
	 * @return int
	 */
	public static function form_id(): int {
		$id = (int) get_option( self::OPTION, 0 );

		return ( $id > 0 && self::POST_TYPE === get_post_type( $id ) && 'publish' === get_post_status( $id ) ) ? $id : 0;
	}

	/**
	 * Makes the form if SureForms is active and this plugin has not made one yet. Only an administrator's
	 * dashboard request does this: a visitor's page view never writes anything.
	 *
	 * @return int The form's ID, or 0.
	 */
	public static function ensure_form(): int {
		if ( ! self::is_available() || ! current_user_can( 'manage_options' ) ) {
			return 0;
		}

		// Made once. A form that was made, whatever has happened to it since (unpublished, in the Trash, deleted for good), is never
		// made again: what an administrator did to it stands.
		if ( self::was_made() ) {
			return self::form_id();
		}

		// Several dashboard requests can arrive together: only one makes the form.
		if ( ! self::take_lock() ) {
			return 0;
		}

		try {
			// Another request may have made it while this one waited.
			if ( self::was_made() ) {
				return self::form_id();
			}

			// A form this plugin made before the option was lost (a restored site, say) is found again, not doubled.
			$found = get_posts(
				array(
					'post_type'      => self::POST_TYPE,
					'post_status'    => array( 'publish', 'draft', 'pending', 'private', 'future', 'trash' ),
					'meta_key'       => '_sl_esf_list_with_us_form', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- One lookup, on an administrator's request, only until the form has been made.
					'meta_value'     => '1', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
					'posts_per_page' => 1,
					'fields'         => 'ids',
				)
			);
			if ( $found ) {
				update_option( self::OPTION, (int) $found[0], false );

				return self::form_id();
			}

			$id = wp_insert_post(
				array(
					'post_type'    => self::POST_TYPE,
					'post_status'  => 'publish',
					'post_title'   => 'List With Us enquiry',
					'post_content' => self::fields(),
					'meta_input'   => self::settings(),
				),
				true
			);
			if ( is_wp_error( $id ) || ! $id ) {
				return 0;
			}

			update_option( self::OPTION, (int) $id, false );

			return (int) $id;
		} finally {
			self::release_lock();
		}
	}

	/**
	 * Whether the form has ever been made: its ID is remembered, whether or not the post is still there (it may be
	 * unpublished, in the Trash, or deleted for good).
	 *
	 * @return bool
	 */
	private static function was_made(): bool {
		return (int) get_option( self::OPTION, 0 ) > 0;
	}

	/**
	 * Takes the "making the form" lock the way WordPress core takes its own update lock: a row that can only be
	 * inserted once. A lock older than a minute is from a request that died, and is taken over.
	 *
	 * @return bool Whether this request has the lock.
	 */
	private static function take_lock(): bool {
		global $wpdb;

		$name = self::OPTION . '_lock';
		$now  = time();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Same atomic insert core uses for its own locks.
		$taken = $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO `$wpdb->options` ( `option_name`, `option_value`, `autoload` ) VALUES ( %s, %s, 'no' ) /* LOCK */", $name, (string) $now ) );
		if ( $taken ) {
			return true;
		}

		wp_cache_delete( $name, 'options' );
		wp_cache_delete( 'alloptions', 'options' );
		$since = (int) get_option( $name, 0 );
		if ( $since > 0 && $now - $since > MINUTE_IN_SECONDS ) {
			update_option( $name, (string) $now, false );

			return true;
		}

		return false;
	}

	/**
	 * Gives the lock back.
	 */
	private static function release_lock(): void {
		delete_option( self::OPTION . '_lock' );
	}

	/**
	 * One SureForms field as saved in the form.
	 *
	 * @param string $type  Field type (input, email, url, number, textarea).
	 * @param string $slug  The field's name inside the form.
	 * @param string $label Words above the box.
	 * @param bool   $required Whether it must be filled in.
	 * @param string $area  The place it takes in the page's two-column layout.
	 * @return string
	 */
	private static function field( string $type, string $slug, string $label, bool $required, string $area ): string {
		return '<!-- wp:srfm/' . $type . ' ' . wp_json_encode(
			array(
				'block_id'   => substr( md5( 'sl-esf-lwu-' . $slug ), 0, 8 ),
				'formId'     => 0,
				'label'      => $label,
				'required'   => $required,
				'slug'       => $slug,
				'fieldWidth' => 100,
				'className'  => 'hiraste-lwu-field hiraste-lwu-field--' . $area,
			),
			JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
		) . ' /-->' . "\n";
	}

	/**
	 * The eight fields, in the order a keyboard reaches them: down the two left columns, then the long answer.
	 * The telephone is a plain text box: SureForms' own Phone Number field always draws a country flag and dialling
	 * code (+27) in front of the number, and the design is an empty box.
	 *
	 * @return string
	 */
	private static function fields(): string {
		return self::field( 'input', 'property-name', 'Property name', true, 'property-name' )
			. self::field( 'url', 'website', 'Website', false, 'website' )
			. self::field( 'input', 'location', 'Location', true, 'location' )
			. self::field( 'number', 'guest-capacity', 'Guest capacity', true, 'capacity' )
			. self::field( 'input', 'your-name', 'Your name', true, 'name' )
			. self::field( 'email', 'email', 'Email', true, 'email' )
			. self::field( 'input', 'telephone', 'Telephone', false, 'telephone' )
			. self::field( 'textarea', 'what-makes-your-place-special', 'What makes your place special?', true, 'special' );
	}

	/**
	 * The form's settings: the Submit button, the thank-you message and the email to Hirasté, with the form's
	 * colours set to the site's named teal.
	 *
	 * @return array<string, mixed>
	 */
	private static function settings(): array {
		$defaults = get_registered_meta_keys( 'post', self::POST_TYPE );
		$default  = static function ( string $key, $fallback ) use ( $defaults ) {
			return $defaults[ $key ]['default'] ?? $fallback;
		};

		/**
		 * Where List With Us enquiries are emailed when the form is first made.
		 *
		 * @param string $to Email address.
		 */
		$to = (string) apply_filters( 'sl_esf_list_with_us_notify_to', self::NOTIFY_TO );

		$settings = array(
			'_sl_esf_list_with_us_form'      => '1',
			'_srfm_submit_button_text'       => 'Submit',
			'_srfm_single_page_form_title'   => 0,
			'_srfm_submit_type'              => 'message',
			'_srfm_submit_alignment'         => 'center',
			'_srfm_use_label_as_placeholder' => false,
		);

		$notification            = $default( '_srfm_email_notification', array() );
		$notification            = is_array( $notification ) && isset( $notification[0] ) && is_array( $notification[0] ) ? $notification[0] : array( 'id' => 1 );
		$notification['status']  = true;
		$notification['name']    = 'List With Us enquiry';
		$notification['email_to'] = $to;
		$notification['email_reply_to'] = '{form:email}';
		$notification['from_name']      = '{site_title}';
		$notification['from_email']     = '{admin_email}';
		$notification['email_cc']       = '';
		$notification['email_bcc']      = '';
		$notification['subject']        = 'New List With Us enquiry';
		$notification['email_body']     = '{all_data}';
		$settings['_srfm_email_notification'] = array( $notification );

		$confirmation = $default( '_srfm_form_confirmation', array() );
		if ( is_array( $confirmation ) && isset( $confirmation[0] ) && is_array( $confirmation[0] ) ) {
			$confirmation[0]['confirmation_type'] = 'same page';
			$confirmation[0]['submission_action'] = 'hide form';
			$confirmation[0]['message']           = '<p>Thank you for getting in touch. We will take a look and come back to you soon.</p>';
			$settings['_srfm_form_confirmation']  = $confirmation;
		}

		return $settings;
	}
}
