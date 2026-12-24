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
}
