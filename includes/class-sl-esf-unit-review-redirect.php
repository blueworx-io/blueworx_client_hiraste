<?php
/**
 * Unit and review pages have nothing of their own to show: a unit's details open in a pop-up on its property page, and
 * reviews are listed there. So a visitor who lands on one is sent to the property instead: a unit opens its details
 * (the pop-up reads unit_id), a review lands on the reviews. One with no published property goes to the properties list.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Unit_Review_Redirect {

	public function __construct() {
		add_action( 'template_redirect', array( $this, 'redirect' ) );
	}

	public function redirect(): void {
		if ( is_preview() || ! is_singular( array( 'unit', 'review' ) ) ) {
			return;
		}

		$id       = (int) get_queried_object_id();
		$is_unit  = 'unit' === get_post_type( $id );
		$property = $is_unit ? (int) sl_esf_field( 'unit_property', $id ) : 0;
		if ( ! $property ) {
			$property = self::property_listing( $is_unit ? 'select_units' : 'select_reviews', $id );
		}

		if ( ! $property || 'property' !== get_post_type( $property ) || 'publish' !== get_post_status( $property ) ) {
			$archive = get_post_type_archive_link( 'property' );
			wp_safe_redirect( $archive ? $archive : home_url( '/' ), 302 );
			exit;
		}

		$target = get_permalink( $property );
		$target = $is_unit ? add_query_arg( 'unit_id', $id, $target ) : $target . '#reviews';
		wp_safe_redirect( $target, 301 );
		exit;
	}

	/**
	 * The first published property whose list in $key holds $id. Lists are stored as arrays of ID strings, so the ID
	 * is matched with its quotes and never inside a longer number.
	 */
	private static function property_listing( string $key, int $id ): int {
		$found = get_posts(
			array(
				'post_type'        => 'property',
				'post_status'      => 'publish',
				'numberposts'      => 1,
				'fields'           => 'ids',
				'orderby'          => 'ID',
				'order'            => 'ASC',
				'suppress_filters' => false,
				'meta_query'       => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- One lookup, only on a page nobody links to.
					array(
						'key'     => $key,
						'value'   => '"' . $id . '"',
						'compare' => 'LIKE',
					),
				),
			)
		);
		return $found ? (int) $found[0] : 0;
	}
}
