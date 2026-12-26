<?php
/**
 * The category and user fields ACF used to show: featured image and two descriptions on WordPress's own add and edit
 * forms for amenities, collections and destinations, and contact number and profile picture on the profile screen.
 *
 * Each value stays in ACF's meta key and shape. A field whose value comes back as it was shown is not written, so it
 * keeps its stored bytes. A person's favourites are their own list and are not offered here.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Draws and saves the category and user fields.
 */
final class SL_ESF_Term_User_Fields {

	const NONCE = 'sl_esf_fields_form';

	/** The user fields offered on the profile screen. */
	const USER_FIELDS = array( 'contact_number', 'profile_image' );

	const LABELS = array(
		'featured_image'        => 'Featured image',
		'short_description'     => 'Short description',
		'secondary_description' => 'Secondary description',
		'contact_number'        => 'Contact number',
		'profile_image'         => 'Profile picture',
	);

	public function __construct() {
		// While ACF is on it shows and saves these fields itself; two copies would overwrite each other.
		if ( SL_ESF_Content_Types::acf_active() ) {
			return;
		}
		foreach ( array_keys( SL_ESF_Fields::MAP['term'] ) as $taxonomy ) {
			add_action( $taxonomy . '_add_form_fields', array( $this, 'add_term_fields' ) );
			add_action( $taxonomy . '_edit_form_fields', array( $this, 'edit_term_fields' ), 10, 2 );
			add_action( 'created_' . $taxonomy, array( $this, 'save_term' ) );
			add_action( 'edited_' . $taxonomy, array( $this, 'save_term' ) );
		}
		add_action( 'show_user_profile', array( $this, 'user_fields' ) );
		add_action( 'edit_user_profile', array( $this, 'user_fields' ) );
		add_action( 'personal_options_update', array( $this, 'save_user' ) );
		add_action( 'edit_user_profile_update', array( $this, 'save_user' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue' ) );
	}

	/**
	 * The design system and the media library, on the screens these fields are drawn on.
	 *
	 * @param string $hook_suffix The admin screen being opened.
	 */
	public function enqueue( $hook_suffix ) {
		$screen = get_current_screen();
		$term   = in_array( $hook_suffix, array( 'edit-tags.php', 'term.php' ), true ) && $screen && isset( SL_ESF_Fields::MAP['term'][ $screen->taxonomy ] );
		if ( ! $term && ! in_array( $hook_suffix, array( 'profile.php', 'user-edit.php' ), true ) ) {
			return;
		}
		if ( function_exists( 'blueworx_admin_design_enqueue' ) ) {
			blueworx_admin_design_enqueue();
		}
		wp_enqueue_media();
		wp_add_inline_script( 'media-editor', self::picker_script() );
	}

	/**
	 * Opens the media library from a picture field, and clears one.
	 */
	private static function picker_script() {
		return <<<'JS'
document.addEventListener('click', function (event) {
	var pick = event.target.closest('[data-sl-esf-pick]');
	var clear = event.target.closest('[data-sl-esf-clear]');
	if (!pick && !clear) return;
	event.preventDefault();
	var box = event.target.closest('[data-sl-esf-media]');
	var input = box.querySelector('input[type="hidden"]');
	var preview = box.querySelector('[data-sl-esf-preview]');
	var remove = box.querySelector('[data-sl-esf-clear]');
	if (clear) {
		input.value = '';
		remove.style.display = 'none';
		preview.textContent = '';
		return;
	}
	var frame = wp.media({ title: pick.getAttribute('data-title'), multiple: false, library: { type: 'image' } });
	frame.on('select', function () {
		var picked = frame.state().get('selection').first().toJSON();
		var image = document.createElement('img');
		image.src = picked.sizes && picked.sizes.thumbnail ? picked.sizes.thumbnail.url : picked.url;
		image.alt = '';
		image.width = 64;
		input.value = String(picked.id);
		preview.textContent = '';
		preview.appendChild(image);
		remove.style.display = '';
	});
	frame.open();
});
// A category added without a reload keeps its form, so the picture chosen for it must not carry over to the next.
if (window.jQuery) {
	window.jQuery(document).ajaxSuccess(function (event, xhr, settings) {
		if (!settings || typeof settings.data !== 'string' || settings.data.indexOf('action=add-tag') === -1) return;
		if ((xhr.responseText || '').indexOf('<wp_error') !== -1) return;
		document.querySelectorAll('#addtag [data-sl-esf-media]').forEach(function (box) {
			box.querySelector('input[type="hidden"]').value = '';
			box.querySelector('[data-sl-esf-preview]').textContent = '';
			box.querySelector('[data-sl-esf-clear]').style.display = 'none';
		});
	});
}
JS;
	}

	/**
	 * One control, in the design system's field markup.
	 *
	 * @param string $group  Form array: sl_esf_term or sl_esf_user.
	 * @param string $name   Field name.
	 * @param string $kind   Field kind.
	 * @param mixed  $value  Stored value, as sl_esf_field() reads it.
	 */
	private static function control( $group, $name, $kind, $value ) {
		$input_name = $group . '[' . $name . ']';
		$id         = 'sl-esf-' . str_replace( '_', '-', $name );
		$label      = self::LABELS[ $name ];

		if ( 'image' === $kind ) {
			?>
			<div class="bw-media" data-sl-esf-media>
				<span class="bw-media__empty" data-sl-esf-preview><?php echo $value ? wp_get_attachment_image( (int) $value, array( 64, 64 ) ) : ''; ?></span>
				<span class="bw-media__body">
					<input type="hidden" id="<?php echo esc_attr( $id ); ?>" name="<?php echo esc_attr( $input_name ); ?>" value="<?php echo esc_attr( $value ? (string) $value : '' ); ?>" />
					<span class="bw-media__actions">
						<button type="button" class="bw-btn bw-btn--secondary" data-sl-esf-pick data-title="<?php echo esc_attr( $label ); ?>"><?php esc_html_e( 'Choose an image', 'blueworx-hiraste-enhancements' ); ?></button>
						<button type="button" class="bw-btn bw-btn--link" data-sl-esf-clear <?php echo $value ? '' : 'style="display:none"'; ?>><?php esc_html_e( 'Remove', 'blueworx-hiraste-enhancements' ); ?></button>
					</span>
				</span>
			</div>
			<?php
			return;
		}
		if ( 'textarea' === $kind ) {
			printf( '<textarea id="%s" name="%s" rows="4" class="bw-textarea">%s</textarea>', esc_attr( $id ), esc_attr( $input_name ), esc_textarea( $value ) );
			return;
		}
		printf( '<input type="text" id="%s" name="%s" value="%s" class="bw-input" />', esc_attr( $id ), esc_attr( $input_name ), esc_attr( $value ) );
	}

	/** The fields on a category's Add form. */
	public function add_term_fields( $taxonomy ) {
		wp_nonce_field( self::NONCE, self::NONCE );
		foreach ( SL_ESF_Fields::MAP['term'][ $taxonomy ] as $name => $kind ) {
			?>
			<div class="form-field bw-admin">
				<div class="bw-field">
					<label class="bw-field__label" for="sl-esf-<?php echo esc_attr( str_replace( '_', '-', $name ) ); ?>"><?php echo esc_html( self::LABELS[ $name ] ); ?></label>
					<?php self::control( 'sl_esf_term', $name, $kind, 'image' === $kind ? 0 : '' ); ?>
				</div>
			</div>
			<?php
		}
	}

	/** The fields on a category's Edit form. */
	public function edit_term_fields( $term, $taxonomy ) {
		$first = true;
		foreach ( SL_ESF_Fields::MAP['term'][ $taxonomy ] as $name => $kind ) {
			?>
			<tr class="form-field">
				<th scope="row"><label for="sl-esf-<?php echo esc_attr( str_replace( '_', '-', $name ) ); ?>"><?php echo esc_html( self::LABELS[ $name ] ); ?></label></th>
				<td><div class="bw-admin">
					<?php
					if ( $first ) {
						wp_nonce_field( self::NONCE, self::NONCE );
						$first = false;
					}
					self::control( 'sl_esf_term', $name, $kind, self::shown( 'term', $term->term_id, $name, $kind ) );
					?>
				</div></td>
			</tr>
			<?php
		}
	}

	/** The fields on the profile screen. */
	public function user_fields( $user ) {
		wp_nonce_field( self::NONCE, self::NONCE );
		?>
		<h2><?php esc_html_e( 'Hiraste details', 'blueworx-hiraste-enhancements' ); ?></h2>
		<table class="form-table" role="presentation">
			<?php foreach ( self::USER_FIELDS as $name ) : ?>
				<?php $kind = SL_ESF_Fields::MAP['user']['user'][ $name ]; ?>
				<tr>
					<th><label for="sl-esf-<?php echo esc_attr( str_replace( '_', '-', $name ) ); ?>"><?php echo esc_html( self::LABELS[ $name ] ); ?></label></th>
					<td><div class="bw-admin"><?php self::control( 'sl_esf_user', $name, $kind, self::shown( 'user', $user->ID, $name, $kind ) ); ?></div></td>
				</tr>
			<?php endforeach; ?>
		</table>
		<?php
	}

	/**
	 * What a control shows: the stored text exactly as stored, so sending it back unchanged reads as unchanged.
	 *
	 * @return int|string
	 */
	private static function shown( $object, $id, $name, $kind ) {
		if ( 'image' === $kind ) {
			return sl_esf_field( $name, $id, $object );
		}
		$value = get_metadata( $object, $id, $name, true );
		return is_scalar( $value ) ? (string) $value : '';
	}

	/** Saves a category's fields from its Add or Edit form. */
	public function save_term( $term_id ) {
		$posted = self::posted( 'sl_esf_term' );
		$term   = get_term( $term_id );
		if ( null === $posted || ! $term || is_wp_error( $term ) || ! current_user_can( 'edit_term', $term_id ) ) {
			return;
		}
		foreach ( SL_ESF_Fields::MAP['term'][ $term->taxonomy ] ?? array() as $name => $kind ) {
			if ( array_key_exists( $name, $posted ) ) {
				self::save_value( 'term', $term_id, $name, $kind, $posted[ $name ] );
			}
		}
	}

	/** Saves the user fields from the profile screen. Favourites are never taken from the form. */
	public function save_user( $user_id ) {
		$posted = self::posted( 'sl_esf_user' );
		if ( null === $posted || ! current_user_can( 'edit_user', $user_id ) ) {
			return;
		}
		foreach ( self::USER_FIELDS as $name ) {
			if ( array_key_exists( $name, $posted ) ) {
				self::save_value( 'user', $user_id, $name, SL_ESF_Fields::MAP['user']['user'][ $name ], $posted[ $name ] );
			}
		}
	}

	/**
	 * The form's values for one group, or null when the form was not ours or its nonce fails.
	 *
	 * @param string $group Form array name.
	 * @return array|null
	 */
	private static function posted( $group ) {
		if ( ! isset( $_POST[ self::NONCE ], $_POST[ $group ] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST[ self::NONCE ] ) ), self::NONCE ) || ! is_array( $_POST[ $group ] ) ) {
			return null;
		}
		return wp_unslash( $_POST[ $group ] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Each value is cleaned by its kind in save_value().
	}

	/**
	 * Writes one value if it changed, in ACF's shape.
	 *
	 * @param string $object term or user.
	 * @param int    $id     Term or user ID.
	 * @param string $name   Field name.
	 * @param string $kind   image, textarea or text.
	 * @param mixed  $value  Posted value, unslashed.
	 */
	private static function save_value( $object, $id, $name, $kind, $value ) {
		$value = is_scalar( $value ) ? (string) $value : '';
		if ( 'image' === $kind ) {
			$new = absint( $value );
			if ( $new !== sl_esf_field( $name, $id, $object ) ) {
				update_metadata( $object, $id, $name, $new );
			}
			return;
		}
		// Browsers send a textarea's line breaks as \r\n whatever was stored.
		$was = str_replace( "\r\n", "\n", self::shown( $object, $id, $name, $kind ) );
		if ( str_replace( "\r\n", "\n", $value ) === $was ) {
			return;
		}
		$clean = 'textarea' === $kind ? sanitize_textarea_field( $value ) : sanitize_text_field( $value );
		update_metadata( $object, $id, $name, wp_slash( $clean ) );
	}
}
