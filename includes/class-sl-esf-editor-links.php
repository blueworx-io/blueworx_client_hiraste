<?php
/**
 * Who may link what on the edit screens: a property's units and reviews, and a unit's property.
 *
 * Linking a unit also changes the unit, and through the unit link (SL_ESF_Unit_Link) the property it came from. So a
 * person may only add or remove a record they may edit themselves, and a unit only while its current property is one
 * they may edit too. Anything else already linked stays exactly as it was, and still shows, so a save never quietly
 * unlinks something the person could not have changed.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Permission rules and option lists for the link fields.
 */
final class SL_ESF_Editor_Links {

	/**
	 * Whether the current user may add this record to a list, or take it off one.
	 *
	 * @param int $post_id Linked post ID.
	 */
	public static function may_link( $post_id ) {
		$post_id = (int) $post_id;
		if ( $post_id <= 0 || ! get_post( $post_id ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return false;
		}
		if ( 'unit' === get_post_type( $post_id ) ) {
			$property = (int) sl_esf_field( 'unit_property', $post_id );
			return 0 === $property || current_user_can( 'edit_post', $property );
		}
		return true;
	}

	/**
	 * Whether a unit's property may change from one to another: both ends must be editable by the user.
	 *
	 * @param int $from Current property ID, 0 for none.
	 * @param int $to   New property ID, 0 for none.
	 */
	public static function may_move( $from, $to ) {
		foreach ( array( (int) $from, (int) $to ) as $end ) {
			if ( $end > 0 && ( 'property' !== get_post_type( $end ) || ! current_user_can( 'edit_post', $end ) ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * The list to store: the user's choice among records they may link, with every record they may not link left
	 * where it was.
	 *
	 * @param int[] $current Stored IDs, in order.
	 * @param int[] $chosen  IDs ticked on the screen.
	 * @return int[]
	 */
	public static function merge( array $current, array $chosen ) {
		$out = array();
		foreach ( $current as $id ) {
			if ( in_array( $id, $chosen, true ) || ! self::may_link( $id ) ) {
				$out[] = $id;
			}
		}
		foreach ( $chosen as $id ) {
			if ( ! in_array( $id, $out, true ) && self::may_link( $id ) ) {
				$out[] = $id;
			}
		}
		return $out;
	}

	/**
	 * Records to offer: those the user may link, plus those already linked, by title with the id to tell two of the
	 * same name apart. An already-linked record the user may not change says so.
	 *
	 * @param string $type   Post type to list.
	 * @param int[]  $linked IDs already linked on the record being edited.
	 * @return array<int,array{value:string,label:string}>
	 */
	public static function options( $type, array $linked ) {
		$posts = get_posts( array(
			'post_type'              => $type,
			'post_status'            => array( 'publish', 'future', 'draft', 'pending', 'private' ),
			'numberposts'            => -1,
			'orderby'                => 'title',
			'order'                  => 'ASC',
			'no_found_rows'          => true,
			'update_post_meta_cache' => 'unit' === $type,
			'update_post_term_cache' => false,
		) );
		$out   = array();
		foreach ( $posts as $post ) {
			$is_linked = in_array( $post->ID, $linked, true );
			$allowed   = 'property' === $type ? self::may_move( 0, $post->ID ) : self::may_link( $post->ID );
			if ( ! $allowed && ! $is_linked ) {
				continue;
			}
			$title = '' === $post->post_title ? __( '(no title)', 'blueworx-hiraste-enhancements' ) : $post->post_title;
			$label = sprintf( '%s (#%d)', $title, $post->ID );
			if ( ! $allowed ) {
				$label .= ' ' . __( '(you cannot change this one)', 'blueworx-hiraste-enhancements' );
			}
			$out[] = array(
				'value' => (string) $post->ID,
				'label' => $label,
			);
		}
		return $out;
	}
}
