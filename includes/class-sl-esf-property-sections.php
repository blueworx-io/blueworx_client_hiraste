<?php
/**
 * The sections of a property page, each drawn by one static method so a block, the property page and
 * the unit dialog can all use the same markup.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Property_Sections {

	/** True once a unit card has been drawn on this page, so the details dialog is printed. */
	public static bool $unit_cards_drawn = false;

	/** The property page's own icons, read once each (assets/images/property/<name>.svg). */
	private static array $icons = array();

	/**
	 * One of the property page's icons (the same drawings as the live site), as an inline picture screen readers skip.
	 *
	 * @param string $name  The file's name without .svg: units, sleeps, bedrooms, map-pin, road, rail, air.
	 * @param string $class The class for the svg element.
	 * @return string The svg, or an empty string when there is no such icon.
	 */
	public static function icon( string $name, string $class ): string {
		if ( ! array_key_exists( $name, self::$icons ) ) {
			$file                 = SL_ESF_PLUGIN_DIR . 'assets/images/property/' . sanitize_file_name( $name ) . '.svg';
			self::$icons[ $name ] = is_readable( $file ) ? trim( (string) file_get_contents( $file ) ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A file of the plugin's own.
		}
		if ( '' === self::$icons[ $name ] ) {
			return '';
		}

		return preg_replace( '/^<svg\b/', '<svg class="' . esc_attr( $class ) . '" aria-hidden="true" focusable="false"', self::$icons[ $name ], 1 );
	}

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
			// An SVG is drawn from its own file: a resized copy of one does not exist, and the image service builds a broken address for it.
			$picture  = $image_id ? wp_get_attachment_image(
				$image_id,
				'image/svg+xml' === get_post_mime_type( $image_id ) ? 'full' : array( 50, 50 ),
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
	 *                         autoplay (seconds, 0 = off; default 4, or the old timing for the Elementor widget),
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
				'autoplay'    => null,
			)
		);

		// Plugin carousels default to four seconds, with the hover, focus and reduced-motion stops. The Elementor
		// widget keeps its old timing (no attribute).
		if ( null === $args['autoplay'] && ! $args['elementor'] ) {
			$args['autoplay'] = 4;
		}

		$columns = array_values( (array) $args['columns'] ) + array( 3, 2, 1 );
		$tag     = 'article' === $args['slide_tag'] ? 'article' : 'div';
		$class   = trim( (string) $args['slide_class'] . ' sl-esf-related-carousel__slide' );

		// Opt-in: seconds between slides (0 = off). The carousel then also stops while hovered or focused, and for
		// visitors who prefer reduced motion. Without it the carousel behaves as it always has.
		$autoplay = null === $args['autoplay'] ? '' : ' data-sl-esf-carousel-autoplay="' . esc_attr( (string) max( 0, (float) $args['autoplay'] ) ) . '"';

		$html = sprintf(
			'<div class="sl-esf-related-carousel" data-sl-esf-carousel' . $autoplay . ' data-sl-esf-carousel-loop="%d" data-sl-esf-carousel-columns-desktop="%d" data-sl-esf-carousel-columns-tablet="%d" data-sl-esf-carousel-columns-mobile="%d"><div class="sl-esf-related-carousel__viewport"><div class="sl-esf-related-carousel__track" data-sl-esf-carousel-track>',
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
					'alt'     => '',
					'loading' => 'lazy',
				)
			) : '';

			$facts = self::unit_facts( $id );

			$card  = '<article class="sl-esf-unit-card">';
			$card .= '<button type="button" class="sl-esf-unit-card__open" data-sl-esf-unit="' . esc_attr( (string) $id ) . '">';
			$card .= $picture . '<span class="sl-esf-unit-card__title">' . esc_html( get_the_title( $id ) ) . '</span></button>';
			if ( '' !== $facts ) {
				$card .= '<ul class="sl-esf-unit-card__facts">' . $facts . '</ul>';
			}
			$cards[] = $card . '</article>';
		}

		if ( $cards ) {
			self::$unit_cards_drawn = true;
		}

		return $cards ? self::layout( $cards, $args, 'units' ) : '';
	}

	/**
	 * A unit's Sleeps, Bedrooms and Bathrooms as list items.
	 *
	 * @param int $unit_id The unit.
	 * @return string The list items, or an empty string when none are filled in.
	 */
	private static function unit_facts( int $unit_id ): string {
		// Each fact's words around its number ("Sleeps 4", "2 Bedrooms"): the number and the words are in their own
		// spans, so a card can show an icon and the number alone while screen readers still hear the words.
		$formats = array(
			'total_guests'    => array( 'guests', __( 'Sleeps %s', 'blueworx-hiraste-enhancements' ) ),
			'total_bedrooms'  => array( 'bedrooms', __( '%s Bedrooms', 'blueworx-hiraste-enhancements' ) ),
			'total_bathrooms' => array( 'bathrooms', __( '%s Bathrooms', 'blueworx-hiraste-enhancements' ) ),
		);
		$facts   = '';
		foreach ( $formats as $field => $fact ) {
			$value = trim( (string) sl_esf_field( $field, $unit_id ) );
			if ( '' === $value || ( is_numeric( $value ) && 0.0 === (float) $value ) ) {
				continue;
			}
			$words = explode( '%s', $fact[1], 2 );
			$html  = '' !== $words[0] ? '<span class="sl-esf-unit-card__fact-label">' . esc_html( $words[0] ) . '</span>' : '';
			$html .= '<span class="sl-esf-unit-card__fact-value">' . esc_html( $value ) . '</span>';
			$html .= isset( $words[1] ) && '' !== $words[1] ? '<span class="sl-esf-unit-card__fact-label">' . esc_html( $words[1] ) . '</span>' : '';
			$facts .= '<li class="sl-esf-unit-card__fact sl-esf-unit-card__fact--' . $fact[0] . '">' . $html . '</li>';
		}
		return $facts;
	}

	/**
	 * Rich text drawn the way ACF drew a wysiwyg field.
	 *
	 * @param string $html The stored text.
	 * @return string The formatted HTML.
	 */
	public static function rich_text( string $html ): string {
		if ( isset( $GLOBALS['wp_embed'] ) && is_object( $GLOBALS['wp_embed'] ) ) {
			$html = $GLOBALS['wp_embed']->autoembed( $html );
		}
		$html = wptexturize( $html );
		$html = convert_smilies( $html );
		$html = wpautop( $html );
		$html = shortcode_unautop( $html );
		return do_shortcode( $html );
	}

	/**
	 * What the unit dialog shows for one unit.
	 *
	 * @param int $unit_id The unit.
	 * @return string The HTML.
	 */
	public static function unit_details( int $unit_id ): string {
		$html  = '<article class="sl-esf-unit-details">';
		$html .= '<h2 class="sl-esf-unit-details__title" id="sl-esf-unit-dialog-title">' . esc_html( get_the_title( $unit_id ) ) . '</h2>';

		$facts = self::unit_facts( $unit_id );
		if ( '' !== $facts ) {
			$html .= '<ul class="sl-esf-unit-card__facts sl-esf-unit-details__facts">' . $facts . '</ul>';
		}

		$terms = get_the_terms( $unit_id, 'amenities' );
		if ( is_array( $terms ) && $terms ) {
			usort(
				$terms,
				static function ( $a, $b ) {
					return strcasecmp( $a->name, $b->name );
				}
			);
			$html .= '<h3 class="sl-esf-unit-details__heading">' . esc_html__( 'Amenities', 'blueworx-hiraste-enhancements' ) . '</h3><ul class="sl-esf-unit-details__amenities">';
			foreach ( $terms as $term ) {
				$html .= '<li>' . esc_html( $term->name ) . '</li>';
			}
			$html .= '</ul>';
		}

		$gallery  = maybe_unserialize( sl_esf_field( 'unit_gallery', $unit_id ) );
		$pictures = '';
		foreach ( is_array( $gallery ) ? $gallery : array() as $attachment_id ) {
			$picture = is_numeric( $attachment_id ) ? wp_get_attachment_image( absint( $attachment_id ), 'large', false, array( 'loading' => 'lazy' ) ) : '';
			if ( '' !== $picture ) {
				$pictures .= '<li class="sl-esf-unit-details__picture">' . $picture . '</li>';
			}
		}
		if ( '' !== $pictures ) {
			$html .= '<ul class="sl-esf-unit-details__gallery">' . $pictures . '</ul>';
		}

		$description = trim( (string) sl_esf_field( 'unit_description', $unit_id ) );
		if ( '' !== $description ) {
			$html .= '<h3 class="sl-esf-unit-details__heading">' . esc_html__( 'Description', 'blueworx-hiraste-enhancements' ) . '</h3>';
			$html .= '<div class="sl-esf-unit-details__description">' . self::rich_text( $description ) . '</div>';
		}

		return $html . '</article>';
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
