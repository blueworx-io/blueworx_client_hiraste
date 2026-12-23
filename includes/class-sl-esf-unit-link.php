<?php
/**
 * Unit and property link.
 *
 * A property lists its units (select_units) and each unit names its property (unit_property). ACF used to keep the
 * two in step. This does it now: a change on either side is mirrored on the other. A unit belongs to at most one
 * property, and units added from the unit side go at the end of the property's list.
 */

if ( ! defined( 'ABSPATH' ) ) exit;

final class SL_ESF_Unit_Link {

	const UNITS    = 'select_units';
	const PROPERTY = 'unit_property';

	/** True while this class is writing, so its own writes do not run it again. */
	private static $busy = false;

	public function __construct() {
		foreach ( [ 'added', 'updated', 'deleted' ] as $event ) {
			add_action( $event . '_post_meta', [ $this, 'on_change' ], 10, 3 );
		}
	}

	/**
	 * @param int|int[] $meta_id Meta ID (or IDs when deleted).
	 * @param int       $post_id Post the meta belongs to.
	 * @param string    $key     Meta key.
	 */
	public function on_change( $meta_id, $post_id, $key ) {
		if ( self::$busy || ( self::UNITS !== $key && self::PROPERTY !== $key ) ) {
			return;
		}

		$type = get_post_type( $post_id );
		self::$busy = true;
		try {
			if ( self::UNITS === $key && 'property' === $type ) {
				$this->sync_property( (int) $post_id );
			} elseif ( self::PROPERTY === $key && 'unit' === $type ) {
				$this->sync_unit( (int) $post_id );
			}
		} finally {
			self::$busy = false;
		}
	}

	/** The property's list is the truth: point those units at it, and release any that no longer belong. */
	private function sync_property( $property_id ) {
		$listed = $this->units_of( $property_id );

		foreach ( $listed as $unit_id ) {
			$current = (int) sl_esf_field( self::PROPERTY, $unit_id );
			if ( $current === $property_id ) {
				continue;
			}
			if ( $current && 'property' === get_post_type( $current ) ) {
				$this->remove_from_list( $current, $unit_id );
			}
			update_post_meta( $unit_id, self::PROPERTY, $property_id );
		}

		$pointing = get_posts( [
			'post_type'   => 'unit',
			'post_status' => 'any',
			'numberposts' => -1,
			'fields'      => 'ids',
			'meta_key'    => self::PROPERTY,
			'meta_value'  => (string) $property_id,
		] );
		foreach ( array_diff( $pointing, $listed ) as $unit_id ) {
			delete_post_meta( $unit_id, self::PROPERTY );
		}
	}

	/** The unit's property is the truth: list it there, and take it off every other property. */
	private function sync_unit( $unit_id ) {
		$property_id = (int) sl_esf_field( self::PROPERTY, $unit_id );
		if ( $property_id && 'property' !== get_post_type( $property_id ) ) {
			$property_id = 0;
		}

		$holders = get_posts( [
			'post_type'   => 'property',
			'post_status' => 'any',
			'numberposts' => -1,
			'fields'      => 'ids',
			'meta_query'  => [ [ 'key' => self::UNITS, 'value' => '"' . $unit_id . '"', 'compare' => 'LIKE' ] ],
		] );
		foreach ( $holders as $holder_id ) {
			if ( $holder_id !== $property_id ) {
				$this->remove_from_list( $holder_id, $unit_id );
			}
		}

		if ( $property_id ) {
			$list = $this->units_of( $property_id );
			if ( ! in_array( $unit_id, $list, true ) ) {
				$list[] = $unit_id;
				update_post_meta( $property_id, self::UNITS, $list );
			}
		}
	}

	/** A property's listed units, order kept, anything that is not a unit left out. */
	private function units_of( $property_id ) {
		$ids = (array) sl_esf_field( self::UNITS, $property_id );
		return array_values( array_filter( array_unique( array_map( 'intval', $ids ) ), function ( $id ) {
			return 'unit' === get_post_type( $id );
		} ) );
	}

	private function remove_from_list( $property_id, $unit_id ) {
		$all  = array_map( 'intval', (array) sl_esf_field( self::UNITS, $property_id ) );
		$left = array_values( array_diff( $all, [ $unit_id ] ) );
		if ( $left === $all ) {
			return;
		}
		if ( $left ) {
			update_post_meta( $property_id, self::UNITS, $left );
		} else {
			delete_post_meta( $property_id, self::UNITS );
		}
	}
}
