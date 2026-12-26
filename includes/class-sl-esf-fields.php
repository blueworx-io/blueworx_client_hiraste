<?php
/**
 * The Hiraste fields, and one way to read them.
 *
 * ACF PRO keeps these today. The values stay in the meta keys ACF used, in the shapes ACF stored them in, so nothing is
 * copied or renamed and ACF could be switched back on and still read them. This registers every field (so the editor
 * and the REST API can see it), keeps writes in ACF's shapes, and gives sl_esf_field() for reading.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Registers the fields and reads them in plain PHP types.
 */
final class SL_ESF_Fields {

	/**
	 * Field kinds: text, textarea, richtext, url, number, image, gallery, one, many, select.
	 *
	 * Object kind => type slug => field name => kind. "post" is keyed by post type, "term" by taxonomy and "user" has
	 * the one type "user".
	 *
	 * @var array<string,array<string,array<string,string>>>
	 */
	const MAP = array(
		'post' => array(
			'property' => array(
				'google_map_link'       => 'url',
				'road_details'          => 'text',
				'rail_description'      => 'text',
				'air_details'           => 'text',
				'image_gallery'         => 'gallery',
				'tagline'               => 'text',
				'location'              => 'text',
				'booking_link'          => 'url',
				'pricing_overview'      => 'text',
				'short_description'     => 'textarea',
				'description'           => 'richtext',
				'total_units'           => 'number',
				'total_guests'          => 'number',
				'total_bedrooms'        => 'number',
				'stay_details'          => 'richtext',
				'room_image'            => 'image',
				'room_description'      => 'richtext',
				'activity_image'        => 'image',
				'activity_description'  => 'richtext',
				'location_image'        => 'image',
				'location_description'  => 'richtext',
				'property_has_reviews'  => 'select',
				'select_reviews'        => 'many',
				'team_image'            => 'image',
				'team_description'      => 'richtext',
				'property_has_units'    => 'select',
				'select_units'          => 'many',
			),
			'unit'     => array(
				'unit_property'    => 'one',
				'unit_description' => 'richtext',
				'unit_gallery'     => 'gallery',
				'total_rooms'      => 'number',
				'total_guests'     => 'number',
				'total_bedrooms'   => 'number',
				'total_bathrooms'  => 'number',
			),
			'review'   => array(
				'review_copy' => 'textarea',
				'first_name'  => 'text',
				'last_name'   => 'text',
				'location'    => 'text',
			),
		),
		'term' => array(
			'amenities'    => array(
				'featured_image'        => 'image',
				'short_description'     => 'textarea',
				'secondary_description' => 'textarea',
			),
			'collections'  => array(
				'featured_image'        => 'image',
				'short_description'     => 'textarea',
				'secondary_description' => 'textarea',
			),
			'destinations' => array(
				'featured_image'        => 'image',
				'short_description'     => 'textarea',
				'secondary_description' => 'textarea',
			),
		),
		'user' => array(
			'user' => array(
				'favourites'     => 'many',
				'contact_number' => 'text',
				'profile_image'  => 'image',
			),
		),
	);

	public function __construct() {
		// After the types are registered (content types run at 99).
		add_action( 'init', array( $this, 'register' ), 100 );
	}

	/**
	 * Registers every field with WordPress.
	 */
	public function register() {
		foreach ( self::MAP as $object => $types ) {
			foreach ( $types as $type => $fields ) {
				foreach ( $fields as $name => $kind ) {
					$args = $this->meta_args( $object, $kind );
					if ( 'post' === $object ) {
						register_post_meta( $type, $name, $args );
					} elseif ( 'term' === $object ) {
						register_term_meta( $type, $name, $args );
					} else {
						register_meta( 'user', $name, $args );
					}
				}
			}
		}
	}

	/**
	 * Registration arguments for one field.
	 *
	 * @param string $object Object kind: post, term or user.
	 * @param string $kind   Field kind.
	 * @return array
	 */
	private function meta_args( $object, $kind ) {
		$list = in_array( $kind, array( 'gallery', 'many' ), true );
		$id   = in_array( $kind, array( 'image', 'one' ), true );

		if ( $list ) {
			$schema = array(
				'type'  => 'array',
				'items' => array( 'type' => 'integer' ),
			);
		} elseif ( $id ) {
			$schema = array( 'type' => 'integer' );
		} else {
			$schema = array( 'type' => 'string' );
		}
		// A person's own details and favourites are for the editor only, never for the public user list.
		if ( 'user' === $object ) {
			$schema['context'] = array( 'edit' );
		}

		return array(
			'type'              => $list ? 'array' : ( $id ? 'integer' : 'string' ),
			'single'            => true,
			'show_in_rest'      => array( 'schema' => $schema ),
			'sanitize_callback' => array( __CLASS__, 'sanitize_' . ( $list ? 'ids' : ( $id ? 'id' : 'text' ) ) ),
			'auth_callback'     => array( __CLASS__, 'can_edit_' . $object ),
		);
	}

	/**
	 * Stores a single ID as ACF does: a string, empty when there is none. A value that is not a number (a link another
	 * plugin wrote to the same key) is left as it is.
	 *
	 * @param mixed $value Value being saved.
	 * @return mixed
	 */
	public static function sanitize_id( $value ) {
		if ( ! is_numeric( $value ) ) {
			return $value;
		}
		$id = absint( $value );
		return $id ? (string) $id : '';
	}

	/**
	 * Stores a list of IDs as ACF does: an array of ID strings.
	 *
	 * @param mixed $value Value being saved.
	 * @return string[]
	 */
	public static function sanitize_ids( $value ) {
		return array_map( 'strval', self::to_ids( $value ) );
	}

	/**
	 * Text, numbers and links are stored as text.
	 *
	 * @param mixed $value Value being saved.
	 * @return string
	 */
	public static function sanitize_text( $value ) {
		return is_scalar( $value ) ? (string) $value : '';
	}

	public static function can_edit_post( $allowed, $key, $object_id ) {
		return current_user_can( 'edit_post', $object_id );
	}

	public static function can_edit_term( $allowed, $key, $object_id ) {
		return current_user_can( 'edit_term', $object_id );
	}

	public static function can_edit_user( $allowed, $key, $object_id ) {
		return current_user_can( 'edit_user', $object_id );
	}

	/**
	 * Every ID found in a stored value, in order, whatever shape it was stored in.
	 *
	 * @param mixed $value Stored value.
	 * @return int[]
	 */
	private static function to_ids( $value ) {
		$value = maybe_unserialize( $value );
		if ( is_numeric( $value ) ) {
			$value = array( $value );
		}
		if ( ! is_array( $value ) ) {
			return array();
		}
		$ids = array();
		foreach ( $value as $item ) {
			if ( is_numeric( $item ) && absint( $item ) ) {
				$ids[] = absint( $item );
			}
		}
		return $ids;
	}

	/**
	 * The kind of a field, or '' when it is not one of ours.
	 *
	 * @param string $name   Field name.
	 * @param string $object Object kind.
	 * @return string
	 */
	private static function kind_of( $name, $object ) {
		foreach ( self::MAP[ $object ] as $fields ) {
			if ( isset( $fields[ $name ] ) ) {
				return $fields[ $name ];
			}
		}
		return '';
	}

	/**
	 * Reads one field as a plain PHP value.
	 *
	 * @param string $name      Field name.
	 * @param int    $object_id Post, term or user ID.
	 * @param string $object    post, term or user.
	 * @return int|int[]|string
	 */
	public static function get( $name, $object_id, $object = 'post' ) {
		if ( ! isset( self::MAP[ $object ] ) ) {
			return '';
		}
		$kind  = self::kind_of( $name, $object );
		$value = get_metadata( $object, (int) $object_id, $name, true );

		switch ( $kind ) {
			case 'image':
			case 'one':
				$value = maybe_unserialize( $value );
				return is_numeric( $value ) ? absint( $value ) : 0;
			case 'gallery':
			case 'many':
				return self::to_ids( $value );
			case 'number':
				return is_numeric( $value ) ? (int) $value : '';
			default:
				return is_scalar( $value ) ? (string) $value : '';
		}
	}
}

/**
 * Reads one Hiraste field.
 *
 * Returns an int for an image or a single link (0 when empty), an int[] for a gallery or a list of links (order kept),
 * an int or '' for a number, and a string for everything else.
 *
 * @param string $name      Field name.
 * @param int    $object_id Post, term or user ID.
 * @param string $object    post, term or user.
 * @return int|int[]|string
 */
function sl_esf_field( $name, $object_id, $object = 'post' ) {
	return SL_ESF_Fields::get( $name, $object_id, $object );
}
