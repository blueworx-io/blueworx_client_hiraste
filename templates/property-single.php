<?php
/**
 * The built-in property page. Used instead of the Elementor single-property template when the "Property pages" switch
 * is on in Settings > Property templates.
 *
 * Ten sections, in this order, each left out whole when it has nothing to show: overview, gallery, about, plan your
 * stay, amenities, units, team, reviews, getting here and related properties. A part of a section with nothing in it
 * (Rooms, say, or By rail) is left out too, heading and all.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

if ( have_posts() ) {
	the_post();
}

$sl_id = (int) get_queried_object_id();

// A field's own text, trimmed.
$sl_text = static function ( string $name ) use ( $sl_id ): string {
	return trim( (string) sl_esf_field( $name, $sl_id ) );
};

// Whether stored text holds anything to show: words, a picture or embed, or a shortcode (an empty paragraph is nothing).
$sl_has_content = static function ( string $html ): bool {
	$words = html_entity_decode( wp_strip_all_tags( $html ), ENT_QUOTES, 'UTF-8' );
	if ( '' !== trim( str_replace( "\xC2\xA0", ' ', $words ) ) ) {
		return true;
	}

	return (bool) preg_match( '/<(img|iframe|video|audio|embed|object)\b|\[[a-z]/i', $html );
};

// A rich text field drawn the way ACF drew it, or '' when it is empty.
$sl_rich = static function ( string $name ) use ( $sl_text, $sl_has_content ): string {
	$value = $sl_text( $name );

	return $sl_has_content( $value ) ? SL_ESF_Property_Sections::rich_text( $value ) : '';
};

// A plain text field, escaped, or '' when it is empty.
$sl_plain = static function ( string $name, string $class ) use ( $sl_text ): string {
	$value = $sl_text( $name );

	return '' === $value ? '' : '<p class="' . esc_attr( $class ) . '">' . nl2br( esc_html( $value ) ) . '</p>';
};

// An image field's picture, or '' when there is none.
$sl_picture = static function ( string $name, string $class ) use ( $sl_id ): string {
	$image_id = absint( sl_esf_field( $name, $sl_id ) );

	return $image_id ? (string) wp_get_attachment_image( $image_id, SL_ESF_Property_Templates::GALLERY_SIZE, false, [ 'class' => $class, 'loading' => 'lazy' ] ) : '';
};

// A section's heading, with its id so the section can be named by it.
$sl_heading = static function ( string $section, string $text, string $tag = 'h2' ): string {
	return sprintf( '<%1$s class="sl-esf-property-page__heading" id="%2$s-heading">%3$s</%1$s>', $tag, esc_attr( $section ), esc_html( $text ) );
};

// A part of a section (Rooms, By road): its heading, picture and words; '' when it has neither picture nor words.
$sl_part = static function ( string $title, string $picture, string $words ): string {
	if ( '' === $picture && '' === $words ) {
		return '';
	}

	return '<div class="sl-esf-property-page__part"><h3 class="sl-esf-property-page__subheading">' . esc_html( $title ) . '</h3>'
		. ( '' !== $picture ? '<div class="sl-esf-property-page__picture">' . $picture . '</div>' : '' )
		. ( '' !== $words ? '<div class="sl-esf-property-page__text">' . $words . '</div>' : '' )
		. '</div>';
};

$sl_sections = [];

// 1. Overview: the name, the price, where it is, its facts, the links and the first few amenities.
$sl_overview  = '<h1 class="sl-esf-property-page__title" id="overview-heading">' . esc_html( get_the_title( $sl_id ) ) . '</h1>';
$sl_overview .= $sl_plain( 'pricing_overview', 'sl-esf-property-page__price' );
$sl_overview .= $sl_plain( 'location', 'sl-esf-property-page__location' );

$sl_facts = '';
foreach (
	[
		'total_units'    => __( 'Units', 'blueworx-hiraste-enhancements' ),
		'total_guests'   => __( 'Sleeps', 'blueworx-hiraste-enhancements' ),
		'total_bedrooms' => __( 'Bedrooms', 'blueworx-hiraste-enhancements' ),
	] as $sl_field => $sl_label
) {
	$sl_value = sl_esf_field( $sl_field, $sl_id );
	if ( is_int( $sl_value ) && $sl_value > 0 ) {
		$sl_facts .= '<li class="sl-esf-property-page__fact"><span class="sl-esf-property-page__fact-label">' . esc_html( $sl_label ) . '</span> <span class="sl-esf-property-page__fact-value">' . esc_html( (string) $sl_value ) . '</span></li>';
	}
}
if ( '' !== $sl_facts ) {
	$sl_overview .= '<ul class="sl-esf-property-page__facts">' . $sl_facts . '</ul>';
}

$sl_links = '';
$sl_book  = esc_url( $sl_text( 'booking_link' ) );
if ( '' !== $sl_book ) {
	$sl_links .= '<a class="sl-esf-property-page__button" href="' . $sl_book . '" target="_blank" rel="noopener">' . esc_html__( 'Book now', 'blueworx-hiraste-enhancements' ) . '</a>';
}
$sl_map_link = esc_url( $sl_text( 'google_map_link' ) );
if ( '' !== $sl_map_link ) {
	$sl_links .= '<a class="sl-esf-property-page__link" href="' . $sl_map_link . '" target="_blank" rel="noopener">' . esc_html__( 'View on map', 'blueworx-hiraste-enhancements' ) . '</a>';
}
if ( shortcode_exists( 'favourite_button' ) ) {
	$sl_links .= do_shortcode( '[favourite_button post_id="' . $sl_id . '"]' );
}
if ( '' !== $sl_links ) {
	$sl_overview .= '<div class="sl-esf-property-page__actions">' . $sl_links . '</div>';
}

$sl_overview .= SL_ESF_Property_Sections::amenities(
	$sl_id,
	[
		'limit'     => 6,
		'more_link' => '#amenities',
	]
);
$sl_sections['overview'] = $sl_overview;

// 2. Gallery: the pictures in the order they were saved (or the featured image alone), the first fetched at once.
$sl_slides = [];
foreach ( SL_ESF_Property_Templates::gallery_ids( $sl_id ) as $sl_picture_id ) {
	$sl_attrs = [ 'class' => 'sl-esf-property-page__gallery-image' ];
	if ( $sl_slides ) {
		$sl_attrs['loading'] = 'lazy';
	} else {
		$sl_attrs['loading']       = 'eager';
		$sl_attrs['fetchpriority'] = 'high';
	}
	$sl_img = (string) wp_get_attachment_image( $sl_picture_id, SL_ESF_Property_Templates::GALLERY_SIZE, false, $sl_attrs );
	if ( '' !== $sl_img ) {
		$sl_slides[] = $sl_img;
	}
}
if ( $sl_slides ) {
	$sl_sections['gallery'] = SL_ESF_Property_Sections::carousel(
		$sl_slides,
		[
			'columns'     => [ 2, 2, 1 ],
			'slide_class' => 'sl-esf-property-page__gallery-slide',
			'autoplay'    => 0,
		]
	);
}

// 3. About: the short description and the full one.
$sl_about = $sl_plain( 'short_description', 'sl-esf-property-page__lead' );
$sl_desc  = $sl_rich( 'description' );
if ( '' !== $sl_desc ) {
	$sl_about .= '<div class="sl-esf-property-page__text">' . $sl_desc . '</div>';
}
if ( '' !== $sl_about ) {
	$sl_sections['about'] = $sl_about;
}

// 4. Plan Your Stay: the stay details, then Rooms, Activities and Location.
$sl_stay  = $sl_rich( 'stay_details' );
$sl_parts = $sl_part( __( 'Rooms', 'blueworx-hiraste-enhancements' ), $sl_picture( 'room_image', 'sl-esf-property-page__image' ), $sl_rich( 'room_description' ) )
	. $sl_part( __( 'Activities', 'blueworx-hiraste-enhancements' ), $sl_picture( 'activity_image', 'sl-esf-property-page__image' ), $sl_rich( 'activity_description' ) )
	. $sl_part( __( 'Location', 'blueworx-hiraste-enhancements' ), $sl_picture( 'location_image', 'sl-esf-property-page__image' ), $sl_rich( 'location_description' ) );
if ( '' !== $sl_stay || '' !== $sl_parts ) {
	$sl_sections['plan-your-stay'] = $sl_heading( 'plan-your-stay', __( 'Plan Your Stay', 'blueworx-hiraste-enhancements' ) )
		. ( '' !== $sl_stay ? '<div class="sl-esf-property-page__text">' . $sl_stay . '</div>' : '' )
		. ( '' !== $sl_parts ? '<div class="sl-esf-property-page__parts">' . $sl_parts . '</div>' : '' );
}

// 5. Amenities: all of them.
$sl_amenities = SL_ESF_Property_Sections::amenities( $sl_id );
if ( '' !== $sl_amenities ) {
	$sl_sections['amenities'] = $sl_heading( 'amenities', __( 'Amenities', 'blueworx-hiraste-enhancements' ) ) . $sl_amenities;
}

// 6. Units, in a grid (drawing them also prints the unit details dialog in the footer).
$sl_units = SL_ESF_Property_Sections::units( $sl_id, [ 'layout' => 'grid' ] );
if ( '' !== $sl_units ) {
	$sl_sections['units'] = $sl_heading( 'units', __( 'Units', 'blueworx-hiraste-enhancements' ) ) . $sl_units;
}

// 7. Meet The Team.
$sl_team_picture = $sl_picture( 'team_image', 'sl-esf-property-page__image' );
$sl_team_words   = $sl_rich( 'team_description' );
if ( '' !== $sl_team_picture || '' !== $sl_team_words ) {
	$sl_sections['team'] = $sl_heading( 'team', __( 'Meet The Team', 'blueworx-hiraste-enhancements' ) )
		. '<div class="sl-esf-property-page__team">'
		. ( '' !== $sl_team_picture ? '<div class="sl-esf-property-page__picture">' . $sl_team_picture . '</div>' : '' )
		. ( '' !== $sl_team_words ? '<div class="sl-esf-property-page__text">' . $sl_team_words . '</div>' : '' )
		. '</div>';
}

// 8. What Guests Say, in a carousel.
$sl_reviews = SL_ESF_Property_Sections::reviews( $sl_id, [ 'layout' => 'carousel' ] );
if ( '' !== $sl_reviews ) {
	$sl_sections['reviews'] = $sl_heading( 'reviews', __( 'What Guests Say', 'blueworx-hiraste-enhancements' ) )
		. '<p class="sl-esf-property-page__subtitle">' . esc_html__( 'We Keep Coming Back, So It Must Be Good!', 'blueworx-hiraste-enhancements' ) . '</p>'
		. $sl_reviews;
}

// 9. Location & getting here: the map, then by road, rail and air.
$sl_map    = class_exists( 'SL_ESF_Property_Map' ) ? SL_ESF_Property_Map::render( $sl_id, false ) : '';
$sl_routes = '';
foreach (
	[
		'road_details'     => __( 'By road', 'blueworx-hiraste-enhancements' ),
		'rail_description' => __( 'By rail', 'blueworx-hiraste-enhancements' ),
		'air_details'      => __( 'By air', 'blueworx-hiraste-enhancements' ),
	] as $sl_field => $sl_label
) {
	$sl_routes .= $sl_part( $sl_label, '', $sl_plain( $sl_field, 'sl-esf-property-page__route' ) );
}
if ( '' !== $sl_map || '' !== $sl_routes ) {
	$sl_sections['getting-here'] = $sl_heading( 'getting-here', __( 'Location & getting here', 'blueworx-hiraste-enhancements' ) )
		. $sl_map
		. ( '' !== $sl_routes ? '<div class="sl-esf-property-page__parts sl-esf-property-page__parts--routes">' . $sl_routes . '</div>' : '' );
}

// 10. People Also Like. Drawn here once for the page: the related list added after a property's content (the related
// switch) sees it has been drawn and adds no second one.
$sl_related = SL_ESF_Property_Templates::render_related(
	$sl_id,
	[
		'heading' => __( 'People Also Like', 'blueworx-hiraste-enhancements' ),
		'count'   => 3,
		'columns' => 3,
		'id'      => 'related',
	]
);

$sl_labels = [
	'gallery' => __( 'Photos', 'blueworx-hiraste-enhancements' ),
	'about'   => __( 'About this property', 'blueworx-hiraste-enhancements' ),
];
$sl_page   = '';
foreach ( $sl_sections as $sl_key => $sl_html ) {
	$sl_name  = isset( $sl_labels[ $sl_key ] ) ? ' aria-label="' . esc_attr( $sl_labels[ $sl_key ] ) . '"' : ' aria-labelledby="' . esc_attr( $sl_key ) . '-heading"';
	$sl_page .= sprintf( '<section id="%1$s" class="sl-esf-property-page__section sl-esf-property-page__section--%1$s"%2$s>%3$s</section>', esc_attr( $sl_key ), $sl_name, $sl_html );
}
$sl_page .= $sl_related;

$sl_block_theme = wp_is_block_theme();
if ( $sl_block_theme ) {
	// As on the results page: the block theme's header and footer are drawn before the page head, so the scripts their
	// blocks ask for are known to the head and footer.
	$sl_chrome = explode( SL_ESF_Property_Templates::MAIN_TOKEN, SL_ESF_Property_Templates::block_theme_markup(), 2 );
	?>
<!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
	<meta charset="<?php bloginfo( 'charset' ); ?>" />
	<meta name="viewport" content="width=device-width, initial-scale=1" />
	<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<div class="wp-site-blocks">
	<?php
	echo $sl_chrome[0]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- A block theme's own blocks, drawn by WordPress.
	$sl_main = true;
} else {
	// A classic theme's header may open the page's main element itself (the Enhance theme's does): the page then goes
	// inside it, so there is one main element.
	ob_start();
	get_header();
	$sl_header = (string) ob_get_clean();
	echo $sl_header; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The theme's own header.
	$sl_main = preg_match_all( '/<main[\s>]/i', $sl_header ) <= preg_match_all( '#</main\s*>#i', $sl_header );
}

$sl_tag = $sl_main ? 'main' : 'div';
printf( '<%1$s id="sl-esf-property" class="sl-esf-property-page">', $sl_tag ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two fixed tags.
echo $sl_page; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
printf( '</%s>', $sl_tag ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two fixed tags.

if ( $sl_block_theme ) {
	echo $sl_chrome[1] ?? ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- A block theme's own blocks, drawn by WordPress.
	?>
</div>
	<?php
	wp_footer();
	?>
</body>
</html>
	<?php
} else {
	get_footer();
}
