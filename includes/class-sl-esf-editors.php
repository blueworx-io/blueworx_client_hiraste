<?php
/**
 * Edit screens for properties, units and reviews, on the shared BlueWorx page editor.
 *
 * ACF's edit boxes go when ACF does, so these screens edit the same fields: the meta keys ACF used, in the shapes ACF
 * stored. A field nobody changed is never written, so it stays exactly as it was, even where the editor's own
 * cleaning would have read it differently.
 *
 * The page editor keeps a record screen's values under its own meta keys and only lets a settings screen bring its
 * own read and write. So these are set up as settings screens that bring their own read and write, and the record
 * checks the library would have made are made here instead: the id must be a post of the screen's own type that the
 * user may edit.
 *
 * A screen is opened from the Edit links in each list and reached at admin.php?page=hiraste-property&id=123. It is
 * only set up on the request that opens or saves it, because its lists of units, reviews and properties cost a query.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Sets up the three screens and keeps them to records the user may edit.
 */
final class SL_ESF_Editors {

	const REST_NS = 'blueworx-page-editor/v1';

	/** Post type => screen slug. */
	const SCREENS = array(
		'property' => 'hiraste-property',
		'unit'     => 'hiraste-unit',
		'review'   => 'hiraste-review',
	);

	/** The post type a link field points at. */
	const TARGETS = array(
		'select_units'   => 'unit',
		'select_reviews' => 'review',
		'unit_property'  => 'property',
	);

	/** @var array<string,array<string,array>> Post type => field id => the field as the editor was given it. */
	private $defs = array();

	public function __construct() {
		// While ACF is on, staff keep the screens and Edit links they have: this editor is not reachable.
		if ( SL_ESF_Content_Types::acf_active() ) {
			return;
		}
		add_action( 'admin_menu', array( $this, 'register_for_admin' ), 5 );
		add_action( 'rest_api_init', array( $this, 'register_for_rest' ), 5 );
		add_filter( 'rest_dispatch_request', array( $this, 'guard' ), 10, 2 );
		add_filter( 'get_edit_post_link', array( $this, 'edit_link' ), 10, 2 );
		add_filter( 'post_row_actions', array( $this, 'row_actions' ), 10, 2 );
	}

	/** The screen being opened, if it is one of these. */
	public function register_for_admin() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only decides which screen to set up.
		$type = array_search( isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '', self::SCREENS, true );
		if ( false !== $type ) {
			$this->register( $type, self::requested_id() );
		}
	}

	/** The screen being loaded or saved, if the request is for one of these. */
	public function register_for_rest() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only decides which screen to set up.
		$asked = rawurldecode( ( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '' ) . ' ' . ( isset( $_GET['rest_route'] ) ? wp_unslash( $_GET['rest_route'] ) : '' ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Compared, never stored or printed.
		foreach ( self::SCREENS as $type => $slug ) {
			if ( preg_match( '#' . preg_quote( self::REST_NS . '/' . $slug, '#' ) . '(?![\w-])#', $asked ) ) {
				$this->register( $type, self::requested_id() );
			}
		}
	}

	/** @return int The record id in the address, 0 if none. */
	private static function requested_id() {
		return isset( $_GET['id'] ) ? absint( $_GET['id'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read only to build a link.
	}

	/**
	 * Hands one screen to the page editor.
	 *
	 * @param string $type Post type.
	 * @param int    $id   The record in the address, for the link to WordPress's own screen.
	 */
	private function register( $type, $id ) {
		if ( ! class_exists( '\Blueworx\PageEditor\v1\Editor' ) || ! post_type_exists( $type ) ) {
			return;
		}
		$object = get_post_type_object( $type );
		$tabs   = $this->tabs( $type, $id );

		\Blueworx\PageEditor\v1\Editor::register( array(
			'slug'       => self::SCREENS[ $type ],
			'parent'     => 'edit.php?post_type=' . $type,
			/* translators: %s: singular post type name, e.g. Property. */
			'title'      => sprintf( __( 'Edit %s', 'blueworx-hiraste-enhancements' ), strtolower( $object->labels->singular_name ) ),
			'eyebrow'    => sprintf( 'Hiraste Travel · %s', $object->labels->name ),
			'lede'       => __( 'Nothing changes on the site until you save. Featured image, status and address stay on WordPress\'s own screen.', 'blueworx-hiraste-enhancements' ),
			'store'      => 'option',
			'capability' => $object->cap->edit_posts,
			'tabs'       => $tabs,
			'read'       => function ( $record ) use ( $type ) {
				return $this->read( $type, (int) $record );
			},
			'write'      => function ( $values, $record ) use ( $type ) {
				return $this->write( $type, (array) $values, (int) $record );
			},
		) );
	}

	/**
	 * The screen's tabs, built from LAYOUT, with the link to WordPress's own screen at the end of the first panel.
	 *
	 * @param string $type Post type.
	 * @param int    $id   Record in the address.
	 * @return array
	 */
	private function tabs( $type, $id ) {
		$this->defs[ $type ] = array();
		$tabs                = array();
		$first               = true;
		foreach ( SL_ESF_Editor_Layout::LAYOUT[ $type ] as $tab_id => $tab ) {
			$panels = array();
			foreach ( $tab[1] as $panel_id => $panel ) {
				$fields = array();
				foreach ( $panel[3] as $name ) {
					$field = $this->field( $type, $name, $id );
					if ( null !== $field ) {
						$fields[]                     = $field;
						$this->defs[ $type ][ $name ] = $field;
					}
				}
				if ( $first ) {
					$fields[] = array(
						'id'    => 'wordpress_screen',
						'kind'  => 'link',
						'label' => __( 'Featured image, status and address: open WordPress\'s own screen', 'blueworx-hiraste-enhancements' ),
						'url'   => $id && get_post_type( $id ) === $type ? admin_url( 'post.php?post=' . $id . '&action=edit' ) : admin_url( 'edit.php?post_type=' . $type ),
					);
					$first    = false;
				}
				$panels[] = array(
					'id'      => $panel_id,
					'eyebrow' => $panel[0],
					'title'   => $panel[1],
					'note'    => $panel[2],
					'fields'  => $fields,
				);
			}
			$tabs[] = array(
				'id'     => $tab_id,
				'label'  => $tab[0],
				'panels' => $panels,
			);
		}
		return $tabs;
	}

	/**
	 * One field as the editor draws it, or null when there is nothing to offer (a list with no posts to pick).
	 *
	 * @param string $type Post type.
	 * @param string $name Field name.
	 * @param int    $id   Record in the address, whose links are offered even where the user may not change them.
	 * @return array|null
	 */
	private function field( $type, $name, $id ) {
		$field  = array(
			'id'    => $name,
			'label' => SL_ESF_Editor_Layout::LABELS[ $name ] ?? $name,
		);
		$kind   = 'title' === $name ? 'title' : SL_ESF_Fields::MAP['post'][ $type ][ $name ];
		$linked = in_array( $kind, array( 'one', 'many' ), true ) && $id && get_post_type( $id ) === $type
			? array_filter( (array) sl_esf_field( $name, $id ) )
			: array();
		$yes_no = array(
			array( 'value' => 'True', 'label' => __( 'Yes', 'blueworx-hiraste-enhancements' ) ),
			array( 'value' => 'False', 'label' => __( 'No', 'blueworx-hiraste-enhancements' ) ),
		);

		switch ( $kind ) {
			case 'url':
				return $field + array( 'kind' => 'text', 'format' => 'url' );
			case 'image':
				return $field + array( 'kind' => 'media' );
			case 'gallery':
				return $field + array(
					'kind'   => 'repeater',
					'fields' => array( array( 'id' => 'image', 'kind' => 'media', 'label' => __( 'Picture', 'blueworx-hiraste-enhancements' ) ) ),
				);
			case 'one':
				return $field + array( 'kind' => 'record', 'options' => SL_ESF_Editor_Links::options( self::TARGETS[ $name ], $linked ) );
			case 'many':
				$options = SL_ESF_Editor_Links::options( self::TARGETS[ $name ], $linked );
				return $options ? $field + array( 'kind' => 'scrolllist', 'options' => $options ) : null;
			case 'select':
				// ACF's settings: reviews must be Yes or No and shows Yes until saved; units may be left empty, and
				// shows empty until saved (the editor's own empty choice).
				if ( 'property_has_reviews' === $name ) {
					return $field + array( 'kind' => 'select', 'options' => $yes_no, 'default' => 'True', 'required' => true );
				}
				return $field + array( 'kind' => 'select', 'options' => $yes_no );
			default:
				// text, textarea, richtext, number and title share their names with the editor's kinds.
				return $field + array( 'kind' => $kind );
		}
	}

	/**
	 * Whether this user may edit this record on this type's screen.
	 *
	 * @param string $type Post type.
	 * @param int    $id   Post ID.
	 */
	private static function may_edit( $type, $id ) {
		return $id > 0 && get_post_type( $id ) === $type && current_user_can( 'edit_post', $id );
	}

	/**
	 * The record's values in the shapes the editor's controls hold.
	 *
	 * @param string $type Post type.
	 * @param int    $id   Post ID.
	 * @return array
	 */
	private function read( $type, $id ) {
		if ( ! self::may_edit( $type, $id ) ) {
			return array();
		}
		$out = array( 'title' => (string) get_post_field( 'post_title', $id, 'raw' ) );
		foreach ( SL_ESF_Fields::MAP['post'][ $type ] as $name => $kind ) {
			$value = sl_esf_field( $name, $id );
			switch ( $kind ) {
				case 'gallery':
					$out[ $name ] = array_map(
						static function ( $image ) {
							return array( 'image' => $image );
						},
						$value
					);
					break;
				case 'many':
					$out[ $name ] = array_map( 'strval', $value );
					break;
				case 'number':
					$out[ $name ] = '' === $value ? 0 : $value;
					break;
				case 'select':
					// Never saved: left out, so the editor shows the field's default. Reviews cannot be empty in ACF, which
					// showed Yes for an empty one, so an empty stored value does the same.
					if ( metadata_exists( 'post', $id, $name ) && ( '' !== $value || 'property_has_reviews' !== $name ) ) {
						$out[ $name ] = $value;
					}
					break;
				default:
					$out[ $name ] = $value;
			}
		}
		return $out;
	}

	/**
	 * Writes only what changed. A value counts as unchanged when it is what the editor makes of the stored value,
	 * so a field nobody touched keeps its stored bytes even where the editor would have cleaned it differently.
	 *
	 * @param string $type   Post type.
	 * @param array  $values Values from the editor, already cleaned by kind.
	 * @param int    $id     Post ID.
	 * @return bool Whether everything that changed was saved.
	 */
	private function write( $type, array $values, $id ) {
		if ( ! self::may_edit( $type, $id ) || ! class_exists( '\Blueworx\PageEditor\v1\Sanitise' ) ) {
			return false;
		}
		$current = $this->read( $type, $id );
		foreach ( $values as $name => $value ) {
			if ( ! isset( $this->defs[ $type ][ $name ] ) ) {
				continue;
			}
			$def   = $this->defs[ $type ][ $name ];
			$shown = array_key_exists( $name, $current ) ? $current[ $name ] : ( $def['default'] ?? '' );
			if ( \Blueworx\PageEditor\v1\Sanitise::field( $def, $shown ) === $value ) {
				continue;
			}
			if ( ! $this->store( $type, $id, $name, $value ) ) {
				return false;
			}
			if ( 'property' === $type && 'google_map_link' === $name ) {
				// A new map link is looked up now, as on WordPress's own save, rather than on a visitor's page.
				SL_ESF_Property_Map::look_up_after_save( $id, get_post( $id ) );
			}
		}
		return true;
	}

	/**
	 * Saves one changed value in the shape ACF stored it, and reports whether it reads back as meant.
	 *
	 * @param string $type  Post type.
	 * @param int    $id    Post ID.
	 * @param string $name  Field name, or "title".
	 * @param mixed  $value Value from the editor.
	 */
	private function store( $type, $id, $name, $value ) {
		if ( 'title' === $name ) {
			$saved = wp_update_post( wp_slash( array( 'ID' => $id, 'post_title' => (string) $value ) ), true );
			return ! is_wp_error( $saved ) && $saved;
		}

		$kind = SL_ESF_Fields::MAP['post'][ $type ][ $name ];
		switch ( $kind ) {
			case 'gallery':
				$meant = array_values( array_filter( array_map(
					static function ( $row ) {
						return is_array( $row ) ? absint( $row['image'] ?? 0 ) : 0;
					},
					(array) $value
				) ) );
				break;
			case 'many':
				$meant = SL_ESF_Editor_Links::merge( sl_esf_field( $name, $id ), array_values( array_filter( array_map( 'absint', (array) $value ) ) ) );
				break;
			case 'one':
				$meant = (int) $value;
				$was   = sl_esf_field( $name, $id );
				if ( $meant !== $was && ! SL_ESF_Editor_Links::may_move( $was, $meant ) ) {
					return false;
				}
				break;
			case 'number':
			case 'image':
				$meant = (int) $value;
				break;
			default:
				$meant = (string) $value;
		}

		// Numbers are stored as text; the field's own sanitize callback turns IDs into ACF's ID strings.
		update_post_meta( $id, $name, wp_slash( 'number' === $kind ? (string) $meant : $meant ) );
		return sl_esf_field( $name, $id ) === $meant;
	}

	/**
	 * Refuses a record that is not this screen's type or that the user may not edit, the way the library refuses one
	 * on a record screen, before the screen's own read or write runs.
	 *
	 * @param mixed           $result  Null to let the route run.
	 * @param WP_REST_Request $request The request.
	 * @return mixed
	 */
	public function guard( $result, $request ) {
		$type = array_search( ltrim( substr( $request->get_route(), strlen( '/' . self::REST_NS ) ), '/' ), self::SCREENS, true );
		if ( null !== $result || false === $type || 0 !== strpos( $request->get_route(), '/' . self::REST_NS . '/' ) ) {
			return $result;
		}
		$id = absint( $request->get_param( 'id' ) );
		if ( self::may_edit( $type, $id ) ) {
			// A unit may only move between properties the user may edit. Said on the field, and nothing is saved.
			$values = $request->get_param( 'values' );
			if ( 'unit' === $type && 'POST' === $request->get_method() && is_array( $values ) && isset( $values['unit_property'] )
				&& absint( $values['unit_property'] ) !== sl_esf_field( 'unit_property', $id )
				&& ! SL_ESF_Editor_Links::may_move( sl_esf_field( 'unit_property', $id ), absint( $values['unit_property'] ) ) ) {
				return new WP_REST_Response( array( 'ok' => false, 'errors' => array( 'unit_property' => __( 'You can only move a unit from and to properties you can edit yourself.', 'blueworx-hiraste-enhancements' ) ) ), 422 );
			}
			return $result;
		}
		$problem = __( 'That record could not be found, or you do not have permission to edit it.', 'blueworx-hiraste-enhancements' );
		if ( 'GET' === $request->get_method() ) {
			return rest_ensure_response( array( 'schema' => null, 'values' => array(), 'problem' => $problem ) );
		}
		return new WP_REST_Response( array( 'ok' => false, 'errors' => array( '_screen' => $problem ) ), 422 );
	}

	/**
	 * In a property, unit or review list, the title and Edit links open the editor.
	 *
	 * @param string $link    The link WordPress made.
	 * @param int    $post_id Post ID.
	 * @return string
	 */
	public function edit_link( $link, $post_id ) {
		global $pagenow;
		$type = get_post_type( $post_id );
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- Only reads which Ajax action redraws the row.
		$quick_edit = wp_doing_ajax() && isset( $_POST['action'] ) && 'inline-save' === $_POST['action'];
		if ( ! isset( self::SCREENS[ $type ] ) || ! is_admin() || ( 'edit.php' !== $pagenow && ! $quick_edit ) ) {
			return $link;
		}
		return admin_url( 'admin.php?page=' . self::SCREENS[ $type ] . '&id=' . (int) $post_id );
	}

	/**
	 * Keeps a way to WordPress's own screen, for the featured image, status and address.
	 *
	 * @param array   $actions Row actions.
	 * @param WP_Post $post    The row's post.
	 * @return array
	 */
	public function row_actions( $actions, $post ) {
		if ( isset( self::SCREENS[ $post->post_type ] ) && isset( $actions['edit'] ) ) {
			$actions['sl_esf_wordpress_screen'] = sprintf(
				'<a href="%s">%s</a>',
				esc_url( admin_url( 'post.php?post=' . $post->ID . '&action=edit' ) ),
				esc_html__( 'Image and status', 'blueworx-hiraste-enhancements' )
			);
		}
		return $actions;
	}
}
