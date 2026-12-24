<?php
/**
 * The sections of a property page, each drawn by one static method so a block, the property page and
 * the unit dialog can all use the same markup.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Property_Sections {

	/**
	 * A property's amenities: each one's picture (50px, no alt text) and name, sorted by name.
	 *
	 * @param int   $post_id The property.
	 * @param array $args    limit (0 = all), columns (1-6), more_link (anchor), more_label.
	 * @return string The HTML, or an empty string when the property has no amenities.
	 */
	public static function amenities( int $post_id, array $args = array() ): string {
		$args = wp_parse_args(
			$args,
			array(
				'limit'      => 0,
				'columns'    => 3,
				'more_link'  => '',
				'more_label' => __( 'see more', 'blueworx-hiraste-enhancements' ),
			)
		);

		$limit      = max( 0, (int) $args['limit'] );
		$columns    = min( 6, max( 1, (int) $args['columns'] ) );
		$more_link  = trim( (string) $args['more_link'] );
		$more_label = trim( (string) $args['more_label'] );
		if ( '' === $more_label ) {
			$more_label = __( 'see more', 'blueworx-hiraste-enhancements' );
		}

		$terms = get_the_terms( $post_id, 'amenities' );
		if ( ! is_array( $terms ) || empty( $terms ) ) {
			return '';
		}

		usort(
			$terms,
			static function ( $a, $b ) {
				return strcasecmp( $a->name, $b->name );
			}
		);

		$hidden = 0;
		if ( $limit > 0 && count( $terms ) > $limit ) {
			$hidden = count( $terms ) - $limit;
			$terms  = array_slice( $terms, 0, $limit );
		}

		$html = sprintf( '<div class="sl-esf-amenities" style="--sl-esf-amenities-columns:%d">', $columns );
		$html .= '<ul class="sl-esf-amenities__list">';
		foreach ( $terms as $term ) {
			$image_id = absint( sl_esf_field( 'featured_image', $term->term_id, 'term' ) );
			$picture  = $image_id ? wp_get_attachment_image(
				$image_id,
				array( 50, 50 ),
				false,
				array(
					'alt'     => '',
					'class'   => 'sl-esf-amenities__image',
					'loading' => 'lazy',
				)
			) : '';

			$html .= '<li class="sl-esf-amenities__item">' . $picture . '<span class="sl-esf-amenities__name">' . esc_html( $term->name ) . '</span></li>';
		}
		$html .= '</ul>';

		if ( $hidden > 0 && '' !== $more_link ) {
			$html .= '<p class="sl-esf-amenities__more"><a href="' . esc_url( $more_link ) . '">' . esc_html( $more_label ) . '</a></p>';
		}

		return $html . '</div>';
	}

	/**
	 * The posts a property links to in a "many" field, in the stored order, published only.
	 *
	 * @param int    $post_id   The property.
	 * @param string $field     The field name.
	 * @param string $has_field The yes/no field for the section.
	 * @param string $type      unit or review.
	 * @return int[] Post IDs.
	 */
	private static function linked_ids( int $post_id, string $field, string $has_field, string $type ): array {
		if ( 'no' === strtolower( trim( (string) sl_esf_field( $has_field, $post_id ) ) ) ) {
			return array();
		}

		$value = maybe_unserialize( sl_esf_field( $field, $post_id ) );
		if ( is_numeric( $value ) || $value instanceof WP_Post ) {
			$value = array( $value );
		}
		if ( ! is_array( $value ) ) {
			return array();
		}

		$ids = array();
		foreach ( $value as $item ) {
			if ( $item instanceof WP_Post ) {
				$item = $item->ID;
			}
			$id = is_numeric( $item ) ? absint( $item ) : 0;
			if ( $id && ! in_array( $id, $ids, true ) && $type === get_post_type( $id ) && 'publish' === get_post_status( $id ) ) {
				$ids[] = $id;
			}
		}

		return $ids;
	}

	/**
	 * Wraps cards in a grid or a carousel (the existing carousel script and styles).
	 *
	 * @param string[] $cards    Each card's HTML.
	 * @param array    $args     layout (grid|carousel), columns (1-4).
	 * @param string   $modifier The section's class, e.g. units.
	 */
	private static function layout( array $cards, array $args, string $modifier ): string {
		$columns  = min( 4, max( 1, (int) ( $args['columns'] ?? 3 ) ) );
		$carousel = 'carousel' === ( $args['layout'] ?? 'grid' );
		$class    = 'sl-esf-property-list sl-esf-property-list--' . $modifier;

		if ( ! $carousel ) {
			$html = sprintf( '<div class="%s" style="--sl-esf-list-columns:%d"><div class="sl-esf-property-list__grid">', esc_attr( $class ), $columns );
			foreach ( $cards as $card ) {
				$html .= '<div class="sl-esf-property-list__item">' . $card . '</div>';
			}
			return $html . '</div></div>';
		}

		return '<div class="' . esc_attr( $class ) . '">' . self::carousel(
			$cards,
			array(
				'columns' => array( $columns, min( 2, $columns ), 1 ),
			)
		) . '</div>';
	}

	/**
	 * The one carousel markup the carousel script drives (assets/sl-esf.js), shared by the blocks and the
	 * Elementor list widget.
	 *
	 * @param string[] $slides Each slide's inner HTML (already escaped).
	 * @param array    $args   columns (desktop, tablet, mobile), loop, arrows, dots, slide_tag, slide_class,
	 *                         elementor (adds Elementor's own arrow and dot classes and icons, for the widget only).
	 * @return string The HTML.
	 */
	public static function carousel( array $slides, array $args = array() ): string {
		$args = wp_parse_args(
			$args,
			array(
				'columns'     => array( 3, 2, 1 ),
				'loop'        => false,
				'arrows'      => true,
				'dots'        => false,
				'slide_tag'   => 'div',
				'slide_class' => '',
				'elementor'   => false,
			)
		);

		$columns = array_values( (array) $args['columns'] ) + array( 3, 2, 1 );
		$tag     = 'article' === $args['slide_tag'] ? 'article' : 'div';
		$class   = trim( (string) $args['slide_class'] . ' sl-esf-related-carousel__slide' );

		$html = sprintf(
			'<div class="sl-esf-related-carousel" data-sl-esf-carousel data-sl-esf-carousel-loop="%d" data-sl-esf-carousel-columns-desktop="%d" data-sl-esf-carousel-columns-tablet="%d" data-sl-esf-carousel-columns-mobile="%d"><div class="sl-esf-related-carousel__viewport"><div class="sl-esf-related-carousel__track" data-sl-esf-carousel-track>',
			$args['loop'] ? 1 : 0,
			absint( $columns[0] ),
			absint( $columns[1] ),
			absint( $columns[2] )
		);
		foreach ( $slides as $slide ) {
			$html .= '<' . $tag . ' class="' . esc_attr( $class ) . '" data-sl-esf-carousel-slide>' . $slide . '</' . $tag . '>';
		}
		$html .= '</div></div>';

		if ( $args['arrows'] ) {
			$svg = '<svg class="sl-esf-related-carousel__icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"><path d="%s" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
			foreach ( array( 'prev', 'next' ) as $direction ) {
				$extra = $args['elementor'] ? ' elementor-swiper-button elementor-swiper-button-' . $direction : '';
				$icon  = $args['elementor']
					? '<span class="eicon-chevron-' . ( 'prev' === $direction ? 'left' : 'right' ) . '" aria-hidden="true"></span>'
					: sprintf( $svg, 'prev' === $direction ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7' );
				$label = 'prev' === $direction ? __( 'Previous', 'blueworx-hiraste-enhancements' ) : __( 'Next', 'blueworx-hiraste-enhancements' );
				$html .= '<button class="sl-esf-related-carousel__arrow sl-esf-related-carousel__arrow--' . $direction . $extra . '" type="button" aria-label="' . esc_attr( $label ) . '" data-sl-esf-carousel-' . $direction . '>' . $icon . '</button>';
			}
		}

		if ( $args['dots'] ) {
			$html .= '<div class="sl-esf-related-carousel__dots' . ( $args['elementor'] ? ' swiper-pagination' : '' ) . '" data-sl-esf-carousel-dots></div>';
		}

		return $html . '</div>';
	}

	/**
	 * The units a property links to, as cards in a grid or a carousel.
	 *
	 * @param int   $property_id The property.
	 * @param array $args        layout (grid|carousel), columns (1-4).
	 * @return string The HTML, or an empty string when there is nothing to show.
	 */
	public static function units( int $property_id, array $args = array() ): string {
		$cards = array();
		foreach ( self::linked_ids( $property_id, 'select_units', 'property_has_units', 'unit' ) as $id ) {
			$image_id = get_post_thumbnail_id( $id );
			$picture  = $image_id ? wp_get_attachment_image(
				$image_id,
				'medium_large',
				false,
				array(
					'class'   => 'sl-esf-unit-card__image',
					'loading' => 'lazy',
				)
			) : '';

			$formats = array(
				'total_guests'    => __( 'Sleeps %s', 'blueworx-hiraste-enhancements' ),
				'total_bedrooms'  => __( '%s Bedrooms', 'blueworx-hiraste-enhancements' ),
				'total_bathrooms' => __( '%s Bathrooms', 'blueworx-hiraste-enhancements' ),
			);
			$facts   = '';
			foreach ( $formats as $field => $format ) {
				$value = trim( (string) sl_esf_field( $field, $id ) );
				if ( '' !== $value ) {
					$facts .= '<li class="sl-esf-unit-card__fact">' . esc_html( sprintf( $format, $value ) ) . '</li>';
				}
			}

			$card  = '<article class="sl-esf-unit-card">';
			$card .= '<button type="button" class="sl-esf-unit-card__open" data-sl-esf-unit="' . esc_attr( (string) $id ) . '">';
			$card .= $picture . '<span class="sl-esf-unit-card__title">' . esc_html( get_the_title( $id ) ) . '</span></button>';
			if ( '' !== $facts ) {
				$card .= '<ul class="sl-esf-unit-card__facts">' . $facts . '</ul>';
			}
			$cards[] = $card . '</article>';
		}

		return $cards ? self::layout( $cards, $args, 'units' ) : '';
	}

	/**
	 * The reviews a property links to, as cards in a grid or a carousel.
	 *
	 * @param int   $property_id The property.
	 * @param array $args        layout (grid|carousel), columns (1-4).
	 * @return string The HTML, or an empty string when there is nothing to show.
	 */
	public static function reviews( int $property_id, array $args = array() ): string {
		$cards = array();
		foreach ( self::linked_ids( $property_id, 'select_reviews', 'property_has_reviews', 'review' ) as $id ) {
			$copy    = trim( (string) sl_esf_field( 'review_copy', $id ) );
			$card    = '<article class="sl-esf-review-card">';
			$card   .= '' !== $copy ? '<p class="sl-esf-review-card__copy">' . nl2br( esc_html( $copy ) ) . '</p>' : '';
			$card   .= '<p class="sl-esf-review-card__name">' . esc_html( get_the_title( $id ) ) . '</p></article>';
			$cards[] = $card;
		}

		return $cards ? self::layout( $cards, $args, 'reviews' ) : '';
	}
}
