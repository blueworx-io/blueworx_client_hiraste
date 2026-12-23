<?php
/**
 * The property, unit and review types and their categories.
 *
 * ACF PRO registers these today. This registers the same six, with the same addresses, so the listings keep working
 * when ACF is switched off. While ACF is on, its registrations win: anything already registered is left alone.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Registers the post types and taxonomies ACF used to register.
 */
final class SL_ESF_Content_Types {

	/**
	 * Option holding the slugs this plugin registered on the last request that changed them.
	 */
	const OPTION = 'sl_esf_registered_types';

	/**
	 * Post types: slug => registration arguments.
	 *
	 * @var array<string,array>
	 */
	const POST_TYPES = array(
		'property' => array(
			'singular'   => 'Property',
			'plural'     => 'Properties',
			'icon'       => 'dashicons-admin-home',
			'has_archive' => 'properties',
			'taxonomies' => array( 'amenities', 'collections', 'destinations' ),
		),
		'unit'     => array(
			'singular'   => 'Unit',
			'plural'     => 'Units',
			'icon'       => 'dashicons-admin-post',
			'has_archive' => false,
			'taxonomies' => array( 'amenities' ),
		),
		'review'   => array(
			'singular'   => 'Review',
			'plural'     => 'Reviews',
			'icon'       => 'dashicons-welcome-write-blog',
			'has_archive' => false,
			'taxonomies' => array(),
		),
	);

	/**
	 * Taxonomies: slug => registration arguments.
	 *
	 * @var array<string,array>
	 */
	const TAXONOMIES = array(
		'amenities'    => array(
			'singular'     => 'Amenity',
			'plural'       => 'Amenities',
			'rewrite_slug' => 'amenities',
			'object_types' => array( 'property', 'unit' ),
		),
		'collections'  => array(
			'singular'     => 'Collection',
			'plural'       => 'Collections',
			'rewrite_slug' => 'collection',
			'object_types' => array( 'property' ),
		),
		'destinations' => array(
			'singular'     => 'Destination',
			'plural'       => 'Destinations',
			'rewrite_slug' => 'destinations',
			'object_types' => array( 'property' ),
		),
	);

	/**
	 * Slugs this plugin registered on this request.
	 *
	 * @var string[]
	 */
	private static $registered = array();

	public function __construct() {
		add_action( 'init', array( $this, 'register' ), 99 );
	}

	/**
	 * Slugs this plugin registered on this request.
	 *
	 * @return string[]
	 */
	public static function registered() {
		return self::$registered;
	}

	/**
	 * Registers whatever is not registered yet, and refreshes the addresses when that list has changed.
	 */
	public function register() {
		self::$registered = array();

		foreach ( self::TAXONOMIES as $slug => $args ) {
			if ( taxonomy_exists( $slug ) ) {
				continue;
			}
			register_taxonomy( $slug, $args['object_types'], $this->taxonomy_args( $slug, $args ) );
			self::$registered[] = $slug;
		}

		foreach ( self::POST_TYPES as $slug => $args ) {
			if ( post_type_exists( $slug ) ) {
				continue;
			}
			register_post_type( $slug, $this->post_type_args( $slug, $args ) );
			self::$registered[] = $slug;
		}

		$last = get_option( self::OPTION, array() );
		if ( ! is_array( $last ) || $last !== self::$registered ) {
			update_option( self::OPTION, self::$registered, true );
			flush_rewrite_rules( false );
		}
	}

	/**
	 * Registration arguments for one post type.
	 *
	 * @param string $slug Post type.
	 * @param array  $args Entry from POST_TYPES.
	 * @return array
	 */
	private function post_type_args( $slug, $args ) {
		$plural   = $args['plural'];
		$singular = $args['singular'];

		return array(
			'labels'       => array(
				'name'          => $plural,
				'singular_name' => $singular,
				'add_new_item'  => sprintf( 'Add New %s', $singular ),
				'edit_item'     => sprintf( 'Edit %s', $singular ),
				'new_item'      => sprintf( 'New %s', $singular ),
				'view_item'     => sprintf( 'View %s', $singular ),
				'search_items'  => sprintf( 'Search %s', $plural ),
				'not_found'     => sprintf( 'No %s found', strtolower( $plural ) ),
				'all_items'     => sprintf( 'All %s', $plural ),
			),
			'public'       => true,
			'hierarchical' => false,
			'show_in_rest' => true,
			'rest_base'    => $slug,
			'menu_icon'    => $args['icon'],
			'has_archive'  => $args['has_archive'],
			'supports'     => array( 'title', 'thumbnail', 'custom-fields' ),
			'taxonomies'   => $args['taxonomies'],
			'rewrite'      => array( 'slug' => $slug ),
		);
	}

	/**
	 * Registration arguments for one taxonomy.
	 *
	 * @param string $slug Taxonomy.
	 * @param array  $args Entry from TAXONOMIES.
	 * @return array
	 */
	private function taxonomy_args( $slug, $args ) {
		$plural   = $args['plural'];
		$singular = $args['singular'];

		return array(
			'labels'            => array(
				'name'          => $plural,
				'singular_name' => $singular,
				'add_new_item'  => sprintf( 'Add New %s', $singular ),
				'edit_item'     => sprintf( 'Edit %s', $singular ),
				'search_items'  => sprintf( 'Search %s', $plural ),
				'all_items'     => sprintf( 'All %s', $plural ),
			),
			'public'            => true,
			'hierarchical'      => false,
			'show_ui'           => true,
			'show_in_rest'      => true,
			'rest_base'         => $slug,
			'show_in_quick_edit' => true,
			'show_admin_column' => false,
			'rewrite'           => array( 'slug' => $args['rewrite_slug'] ),
		);
	}
}
