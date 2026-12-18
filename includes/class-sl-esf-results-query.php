<?php
/**
 * The list of properties for a search or a listing page.
 *
 * One place that works out which properties a request asks for (the page's own destination, collection or
 * amenity, the search words, the search form's choices and the page number), shared by the Elementor results
 * widget and the built-in results block so both show exactly the same properties.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Results_Query {

	/**
	 * The taxonomies a listing page can be for.
	 *
	 * @var string[]
	 */
	const TAXONOMIES = [ 'destinations', 'collections', 'amenities' ];

	/**
	 * The query arguments for the properties the request asks for.
	 *
	 * @param int $posts_per_page How many to show on a page.
	 * @return array
	 */
	public static function args( $posts_per_page ) {
		$search_request = function_exists( 'blueworx_hiraste_enhancements_get_search_request' )
			? blueworx_hiraste_enhancements_get_search_request()
			: [];

		$args = [
			'post_type'           => 'property',
			'post_status'         => 'publish',
			'posts_per_page'      => $posts_per_page,
			'paged'               => self::current_page(),
			'ignore_sticky_posts' => true,
		];

		$search_text = function_exists( 'sl_esf_get_search_text' ) ? sl_esf_get_search_text() : '';
		if ( $search_text !== '' ) {
			$text_ids = sl_esf_find_text_matching_property_ids( $search_text );
			$args['post__in'] = ! empty( $text_ids ) ? $text_ids : [ 0 ];
		}

		$tax_query = self::tax_query( $search_request );
		if ( ! empty( $tax_query ) ) {
			$args['tax_query'] = $tax_query;
		}

		$requirements = function_exists( 'sl_esf_parse_unit_requirements' )
			? sl_esf_parse_unit_requirements( $search_request['unit_boxes'] ?? '' )
			: [];
		$min_units = absint( $search_request['units'] ?? 0 );
		$guests = absint( $search_request['guests'] ?? 0 );

		if ( ! empty( $requirements ) || $min_units || $guests ) {
			$matching_ids = function_exists( 'sl_esf_find_matching_property_ids' )
				? sl_esf_find_matching_property_ids( $requirements, $min_units, $guests )
				: [];

			if ( isset( $args['post__in'] ) ) {
				$matching_ids = array_values( array_intersect( $args['post__in'], $matching_ids ) );
			}

			$args['post__in'] = ! empty( $matching_ids ) ? $matching_ids : [ 0 ];
		}

		return $args;
	}

	/**
	 * The page of results asked for.
	 *
	 * @return int
	 */
	public static function current_page() {
		$paged = absint( get_query_var( 'paged' ) );
		if ( ! $paged ) {
			$paged = absint( get_query_var( 'page' ) );
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public pagination query.
		if ( ! $paged && isset( $_GET['paged'] ) && ! is_array( $_GET['paged'] ) ) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public pagination query.
			$paged = absint( wp_unslash( $_GET['paged'] ) );
		}

		return max( 1, $paged );
	}

	/**
	 * The address's own query values, carried onto every page link (the search words, the form's choices and the
	 * order number), so page 2 asks the same question as page 1.
	 *
	 * @param int|null $shuffle_seed The order number the page used, if it was shuffled.
	 * @return array
	 */
	public static function pagination_args( $shuffle_seed = null ) {
		$args = [];

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public pagination query.
		foreach ( $_GET as $key => $value ) {
			$key = sanitize_key( wp_unslash( $key ) );
			if ( $key === '' || in_array( $key, [ 'paged', 'page' ], true ) ) {
				continue;
			}

			if ( is_array( $value ) ) {
				$args[ $key ] = array_map( 'sanitize_text_field', wp_unslash( $value ) );
				continue;
			}

			$args[ $key ] = sanitize_text_field( wp_unslash( $value ) );
		}

		// Every page link carries the seed this page used, so the next page continues the same order.
		if ( $shuffle_seed ) {
			$args['shuffle'] = absint( $shuffle_seed );
		}

		return $args;
	}

	private static function tax_query( $search_request ) {
		$current_tax_clause = self::current_tax_clause();
		$request_tax_query = self::request_tax_query( $search_request );

		if ( ! empty( $current_tax_clause ) && ! empty( $request_tax_query ) ) {
			return [
				'relation' => 'AND',
				$current_tax_clause,
				$request_tax_query,
			];
		}

		if ( ! empty( $current_tax_clause ) ) {
			return [ $current_tax_clause ];
		}

		return $request_tax_query;
	}

	private static function current_tax_clause() {
		if ( ! is_tax( self::TAXONOMIES ) ) {
			return [];
		}

		$term = get_queried_object();
		if ( ! $term || empty( $term->taxonomy ) || empty( $term->term_id ) ) {
			return [];
		}

		if ( ! in_array( $term->taxonomy, self::TAXONOMIES, true ) ) {
			return [];
		}

		return [
			'taxonomy' => $term->taxonomy,
			'field'    => 'term_id',
			'terms'    => [ absint( $term->term_id ) ],
			'operator' => 'IN',
		];
	}

	private static function request_tax_query( $search_request ) {
		if ( function_exists( 'blueworx_hiraste_enhancements_build_tax_query' ) ) {
			return blueworx_hiraste_enhancements_build_tax_query( $search_request );
		}

		$tax_clauses = [];
		$grouped_terms = [
			'destinations' => [],
			'collections'  => [],
			'amenities'    => [],
		];

		foreach ( $grouped_terms as $taxonomy => $terms ) {
			if ( ! empty( $search_request[ $taxonomy ] ) ) {
				$grouped_terms[ $taxonomy ] = array_merge(
					$grouped_terms[ $taxonomy ],
					array_map( 'absint', (array) $search_request[ $taxonomy ] )
				);
			}
		}

		$destination_term = absint( $search_request['destination_term'] ?? 0 );
		if ( $destination_term ) {
			$grouped_terms['destinations'][] = $destination_term;
		}

		foreach ( $grouped_terms as $taxonomy => $terms ) {
			$terms = array_values( array_unique( array_filter( array_map( 'absint', $terms ) ) ) );
			if ( empty( $terms ) ) {
				continue;
			}

			$tax_clauses[] = [
				'taxonomy' => $taxonomy,
				'field'    => 'term_id',
				'terms'    => $terms,
				'operator' => 'IN',
			];
		}

		if ( empty( $tax_clauses ) ) {
			return [];
		}

		if ( count( $tax_clauses ) < 2 ) {
			return $tax_clauses;
		}

		return array_merge( [ 'relation' => 'AND' ], $tax_clauses );
	}
}
