<?php
/**
 * A grid or carousel of destinations or collections, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Term_Grid {

	/**
	 * Draws the cards.
	 *
	 * @param array $args taxonomy (destinations|collections), layout (grid|carousel), count (1-50), columns (1-5),
	 *                    autoplay (seconds, 0 = off), show_description, button_label.
	 * @return string The HTML, or an empty string when there is nothing to show.
	 */
	public static function render( array $args = array() ): string {
		$args = wp_parse_args(
			$args,
			array(
				'taxonomy'         => 'destinations',
				'layout'           => 'grid',
				'count'            => 20,
				'columns'          => 3,
				'autoplay'         => 0,
				'show_description' => true,
				'button_label'     => '',
			)
		);

		$taxonomy = 'collections' === $args['taxonomy'] ? 'collections' : 'destinations';
		$carousel = 'carousel' === $args['layout'];
		$count    = min( 50, max( 1, (int) $args['count'] ) );
		$columns  = min( 5, max( 1, (int) $args['columns'] ) );
		$label    = trim( (string) $args['button_label'] );
		if ( '' === $label ) {
			$label = __( 'find out more', 'blueworx-hiraste-enhancements' );
		}

		// The plugin orders these taxonomies by the saved order (sl_esf_term_order) for every query.
		$query = array(
			'taxonomy'   => $taxonomy,
			'hide_empty' => true,
		);
		if ( $carousel ) {
			$query['number'] = $count;
		}
		$terms = get_terms( $query );
		if ( ! is_array( $terms ) || ! $terms ) {
			return '';
		}

		$cards = array();
		foreach ( $terms as $term ) {
			$cards[] = self::card( $term, (bool) $args['show_description'], $label );
		}

		if ( $carousel ) {
			return '<div class="sl-esf-term-grid sl-esf-term-grid--carousel">' . SL_ESF_Property_Sections::carousel(
				$cards,
				array(
					'columns'  => array( $columns, min( 2, $columns ), 1 ),
					'autoplay' => max( 0, (float) $args['autoplay'] ),
				)
			) . '</div>';
		}

		$html = sprintf( '<div class="sl-esf-term-grid" style="--sl-esf-list-columns:%d"><div class="sl-esf-property-list__grid">', $columns );
		foreach ( $cards as $index => $card ) {
			$html .= '<div class="sl-esf-property-list__item"' . ( $index >= $count ? ' hidden' : '' ) . '>' . $card . '</div>';
		}
		$html .= '</div>';
		if ( count( $cards ) > $count ) {
			$html .= '<p class="sl-esf-term-grid__more"><button type="button" class="sl-esf-term-grid__more-button" data-sl-esf-load-more>' . esc_html__( 'Load More', 'blueworx-hiraste-enhancements' ) . '</button></p>';
		}
		return $html . '</div>';
	}

	/**
	 * One card.
	 *
	 * @param WP_Term $term             The destination or collection.
	 * @param bool    $show_description Whether to show its short description.
	 * @param string  $label            The button's words.
	 */
	private static function card( WP_Term $term, bool $show_description, string $label ): string {
		$link = get_term_link( $term );
		$url  = is_wp_error( $link ) ? '' : esc_url( $link );

		$image_id = absint( sl_esf_field( 'featured_image', $term->term_id, 'term' ) );
		$picture  = $image_id ? wp_get_attachment_image(
			$image_id,
			'medium_large',
			false,
			array(
				'class'   => 'sl-esf-term-card__image',
				'alt'     => '',
				'loading' => 'lazy',
			)
		) : '';

		$card = '<article class="sl-esf-term-card">';
		if ( $picture ) {
			$card .= '<div class="sl-esf-term-card__media">' . $picture . '</div>';
		}
		$name  = esc_html( $term->name );
		$card .= '<h3 class="sl-esf-term-card__title">' . ( $url ? '<a href="' . $url . '">' . $name . '</a>' : $name ) . '</h3>';

		$description = $show_description ? trim( (string) sl_esf_field( 'short_description', $term->term_id, 'term' ) ) : '';
		if ( '' !== $description ) {
			$card .= '<p class="sl-esf-term-card__description">' . nl2br( esc_html( $description ) ) . '</p>';
		}
		if ( $url ) {
			$card .= '<a class="sl-esf-term-card__button" href="' . $url . '">' . esc_html( $label ) . '</a>';
		}
		return $card . '</article>';
	}
}
