<?php
/**
 * The built-in property page. Used instead of the Elementor single-property template when the "Property pages" switch
 * is on in Settings > Property templates.
 *
 * Laid out as the live site's property page: the photo banner with the name over it and the overview box under it,
 * then the tagline and description beside the photos, Plan Your Stay on a tinted band, the amenities on a teal panel,
 * the units, the team, and a second tinted band with the reviews, the map and how to get there, and related
 * properties. An orange line joins the parts, as on live. Each section is left out whole when it has nothing to
 * show, and a part of a section with nothing in it (Rooms, say, or By rail) is left out too, heading and all.
 *
 * The sections in the page, in order: overview, gallery, about, plan-your-stay, amenities, units, team, reviews,
 * getting-here and related. The gallery comes before the about text in the page but sits to its right on a wide screen
 * and under it on a phone, as on live.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

if ( have_posts() ) {
	the_post();
}

$sl_id    = (int) get_queried_object_id();
$sl_title = get_the_title( $sl_id );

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

// Words cut to their first 400 letters with a "Read more" link, as on live (the plugin's read more script does it).
$sl_read_more = static function ( string $html, string $class = '' ): string {
	return '' === $html ? '' : '<div class="sl-esf-property-page__text read_more_text' . ( '' !== $class ? ' ' . esc_attr( $class ) : '' ) . '">' . $html . '</div>';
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

// A section of the page, named by its heading (or by a label when it has none).
$sl_section = static function ( string $key, string $html, string $label = '' ): string {
	$name = '' !== $label ? ' aria-label="' . esc_attr( $label ) . '"' : ' aria-labelledby="' . esc_attr( $key ) . '-heading"';

	return sprintf( '<section id="%1$s" class="sl-esf-property-page__section sl-esf-property-page__section--%1$s"%2$s>%3$s</section>', esc_attr( $key ), $name, $html );
};

// The orange line that joins two parts of the page.
$sl_line = '<div class="sl-esf-property-page__line" aria-hidden="true"></div>';

// The parts of the page, top to bottom, each joined to the next by the orange line (see the end).
$sl_parts = [];

// 1. Overview: the photo banner with the name over it, then a box with the price, where it is, Book now, the
// favourite heart and the map link on the left, and the units, guests and bedrooms and the first six amenities on the right.
$sl_banner_id    = (int) get_post_thumbnail_id( $sl_id );
$sl_banner_image = $sl_banner_id ? (string) wp_get_attachment_image(
	$sl_banner_id,
	'full',
	false,
	[
		'class'   => 'sl-esf-property-page__banner-image',
		'alt'     => '',
		'loading' => 'eager',
		'sizes'   => '100vw',
	]
) : '';
// hr-over-photo tells the site's header to start see-through over the photo, as on live.
$sl_overview = '<div class="sl-esf-property-page__banner hr-over-photo">' . $sl_banner_image
	. '<h1 class="sl-esf-property-page__title" id="overview-heading">' . esc_html( $sl_title ) . '</h1></div>';

$sl_main  = '';
$sl_price = $sl_text( 'pricing_overview' );
$sl_place = $sl_text( 'location' );
$sl_head  = ( '' !== $sl_price ? '<p class="sl-esf-property-page__price">' . esc_html( $sl_price ) . '</p>' : '' )
	. ( '' !== $sl_place ? '<p class="sl-esf-property-page__location">' . esc_html( $sl_place ) . '</p>' : '' );
$sl_heart = shortcode_exists( 'favourite_button' ) ? do_shortcode( '[favourite_button post_id="' . $sl_id . '"]' ) : '';
if ( '' !== $sl_head || '' !== $sl_heart ) {
	$sl_main .= '<div class="sl-esf-property-page__overview-head">'
		. ( '' !== $sl_head ? '<div class="sl-esf-property-page__where">' . $sl_head . '</div>' : '' )
		. ( '' !== $sl_heart ? '<div class="sl-esf-property-page__heart">' . $sl_heart . '</div>' : '' )
		. '</div>';
}
$sl_book = esc_url( $sl_text( 'booking_link' ) );
if ( '' !== $sl_book ) {
	$sl_main .= '<a class="sl-esf-property-page__button sl-esf-property-page__button--book" href="' . $sl_book . '" target="_blank" rel="noopener">' . esc_html__( 'Book now', 'blueworx-hiraste-enhancements' ) . '</a>';
}
$sl_map_link = esc_url( $sl_text( 'google_map_link' ) );
if ( '' !== $sl_map_link ) {
	$sl_main .= '<hr class="sl-esf-property-page__rule" />'
		. '<a class="sl-esf-property-page__map-link" href="' . $sl_map_link . '" target="_blank" rel="noopener">'
		. SL_ESF_Property_Sections::icon( 'map-pin', 'sl-esf-property-page__map-icon' )
		. '<span>' . esc_html__( 'View on map', 'blueworx-hiraste-enhancements' ) . '</span></a>';
}

$sl_side  = '';
$sl_facts = '';
foreach (
	[
		'total_units'    => [ __( 'Units', 'blueworx-hiraste-enhancements' ), 'units' ],
		'total_guests'   => [ __( 'Sleeps', 'blueworx-hiraste-enhancements' ), 'sleeps' ],
		'total_bedrooms' => [ __( 'Bedrooms', 'blueworx-hiraste-enhancements' ), 'bedrooms' ],
	] as $sl_field => $sl_fact
) {
	$sl_value = sl_esf_field( $sl_field, $sl_id );
	if ( is_int( $sl_value ) && $sl_value > 0 ) {
		$sl_facts .= '<li class="sl-esf-property-page__fact">' . SL_ESF_Property_Sections::icon( $sl_fact[1], 'sl-esf-property-page__fact-icon' )
			. '<span class="sl-esf-property-page__fact-text"><span class="sl-esf-property-page__fact-label">' . esc_html( $sl_fact[0] ) . '</span> <span class="sl-esf-property-page__fact-value">' . esc_html( (string) $sl_value ) . '</span></span></li>';
	}
}
if ( '' !== $sl_facts ) {
	$sl_side .= '<ul class="sl-esf-property-page__facts">' . $sl_facts . '</ul>';
}
$sl_first_amenities = SL_ESF_Property_Sections::amenities(
	$sl_id,
	[
		'limit'      => 6,
		'more_link'  => '#amenities',
		'more_label' => __( 'See more', 'blueworx-hiraste-enhancements' ),
	]
);
if ( '' !== $sl_first_amenities ) {
	$sl_side .= ( '' !== $sl_facts ? '<hr class="sl-esf-property-page__rule" />' : '' ) . $sl_first_amenities;
}

if ( '' !== $sl_main || '' !== $sl_side ) {
	$sl_overview .= '<div class="sl-esf-property-page__overview' . ( '' === $sl_side ? ' sl-esf-property-page__overview--narrow' : '' ) . '">'
		. '<div class="sl-esf-property-page__overview-main">' . $sl_main . '</div>'
		. ( '' !== $sl_side ? '<div class="sl-esf-property-page__overview-side">' . $sl_side . '</div>' : '' )
		. '</div>';
}
$sl_parts[] = [ 'overview', $sl_section( 'overview', $sl_overview ) ];

// 2 and 3. The photos (in the order they were saved, or the featured image alone, the first fetched at once) and the
// tagline over the description, side by side.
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
$sl_intro = '';
if ( $sl_slides ) {
	$sl_intro .= $sl_section(
		'gallery',
		SL_ESF_Property_Sections::carousel(
			$sl_slides,
			[
				'columns'     => [ 1, 1, 1 ],
				'slide_class' => 'sl-esf-property-page__gallery-slide',
				'dots'        => true,
				'autoplay'    => 0,
			]
		),
		__( 'Photos', 'blueworx-hiraste-enhancements' )
	);
}
$sl_tagline     = $sl_text( 'tagline' );
$sl_description = $sl_read_more( $sl_rich( 'description' ) );
if ( '' !== $sl_description ) {
	$sl_intro .= '' !== $sl_tagline
		? $sl_section( 'about', $sl_heading( 'about', $sl_tagline ) . $sl_description )
		: $sl_section( 'about', $sl_description, __( 'About this property', 'blueworx-hiraste-enhancements' ) );
}
if ( '' !== $sl_intro ) {
	$sl_parts[] = [ 'intro', '<div class="sl-esf-property-page__intro">' . $sl_intro . '</div>' ];
}

// 4. Plan Your Stay, on a tinted band: the stay details, a closing line, then Rooms, Activities and Location as cards.
$sl_cards = '';
foreach (
	[
		[ __( 'Rooms', 'blueworx-hiraste-enhancements' ), 'room_image', 'room_description' ],
		[ __( 'Activities', 'blueworx-hiraste-enhancements' ), 'activity_image', 'activity_description' ],
		[ __( 'Location', 'blueworx-hiraste-enhancements' ), 'location_image', 'location_description' ],
	] as $sl_card
) {
	$sl_card_picture = $sl_picture( $sl_card[1], 'sl-esf-property-page__card-image' );
	$sl_card_words   = $sl_read_more( $sl_rich( $sl_card[2] ) );
	if ( '' !== $sl_card_picture || '' !== $sl_card_words ) {
		$sl_cards .= '<div class="sl-esf-property-page__card">' . $sl_card_picture
			. '<h3 class="sl-esf-property-page__card-title">' . esc_html( $sl_card[0] ) . '</h3>' . $sl_card_words . '</div>';
	}
}
$sl_stay = $sl_read_more( $sl_rich( 'stay_details' ), 'sl-esf-property-page__text--centred' );
if ( '' !== $sl_stay || '' !== $sl_cards ) {
	$sl_parts[] = [
		'plan',
		$sl_section(
			'plan-your-stay',
			$sl_heading( 'plan-your-stay', __( 'Plan Your Stay', 'blueworx-hiraste-enhancements' ) )
			. $sl_stay
			. '<p class="sl-esf-property-page__closing">' . esc_html( sprintf( /* translators: %s is the property's name. */ __( 'However you choose to spend your time, %s offers the perfect backdrop for making memories.', 'blueworx-hiraste-enhancements' ), $sl_title ) ) . '</p>'
			. ( '' !== $sl_cards ? '<div class="sl-esf-property-page__cards">' . $sl_cards . '</div>' : '' )
		),
	];
}

// 5. Amenities: all of them, on a teal panel in four columns.
$sl_amenities = SL_ESF_Property_Sections::amenities( $sl_id, [ 'columns' => 4 ] );
if ( '' !== $sl_amenities ) {
	$sl_parts[] = [ 'amenities', $sl_section( 'amenities', $sl_heading( 'amenities', __( 'Amenities', 'blueworx-hiraste-enhancements' ) ) . '<div class="sl-esf-property-page__panel">' . $sl_amenities . '</div>' ) ];
}

// 6. Units, three at a time in a carousel (drawing them also prints the unit details dialog in the footer).
$sl_units = SL_ESF_Property_Sections::units(
	$sl_id,
	[
		'layout'  => 'carousel',
		'columns' => 3,
	]
);
if ( '' !== $sl_units ) {
	$sl_parts[] = [ 'units', $sl_section( 'units', $sl_heading( 'units', __( 'Units', 'blueworx-hiraste-enhancements' ) ) . $sl_units ) ];
}

// 7. Meet The Team.
$sl_team_picture = $sl_picture( 'team_image', 'sl-esf-property-page__image' );
$sl_team_words   = $sl_rich( 'team_description' );
if ( '' !== $sl_team_picture || '' !== $sl_team_words ) {
	$sl_parts[] = [
		'team',
		$sl_section(
			'team',
			$sl_heading( 'team', __( 'Meet The Team', 'blueworx-hiraste-enhancements' ) )
			. '<div class="sl-esf-property-page__team">'
			. ( '' !== $sl_team_picture ? '<div class="sl-esf-property-page__picture">' . $sl_team_picture . '</div>' : '' )
			. ( '' !== $sl_team_words ? '<div class="sl-esf-property-page__text">' . $sl_team_words . '</div>' : '' )
			. '</div>'
		),
	];
}

// 8, 9 and 10, together on a tinted band: What Guests Say (one review at a time), Location & getting here (the map,
// then by road, rail and air), and People Also Like.
$sl_band = [];

$sl_reviews = SL_ESF_Property_Sections::reviews(
	$sl_id,
	[
		'layout'  => 'carousel',
		'columns' => 1,
	]
);
if ( '' !== $sl_reviews ) {
	$sl_band[] = $sl_section( 'reviews', $sl_heading( 'reviews', __( 'What Guests Say', 'blueworx-hiraste-enhancements' ) ) . $sl_reviews );
}

$sl_map    = class_exists( 'SL_ESF_Property_Map' ) ? SL_ESF_Property_Map::render( $sl_id, false ) : '';
$sl_routes = '';
foreach (
	[
		'road_details'     => [ __( 'Access By Road', 'blueworx-hiraste-enhancements' ), 'road' ],
		'rail_description' => [ __( 'Access By Rail', 'blueworx-hiraste-enhancements' ), 'rail' ],
		'air_details'      => [ __( 'Access By Air', 'blueworx-hiraste-enhancements' ), 'air' ],
	] as $sl_field => $sl_route
) {
	$sl_words = $sl_text( $sl_field );
	if ( '' !== $sl_words ) {
		$sl_routes .= '<div class="sl-esf-property-page__route">' . SL_ESF_Property_Sections::icon( $sl_route[1], 'sl-esf-property-page__route-icon' )
			. '<h3 class="sl-esf-property-page__route-title">' . esc_html( $sl_route[0] ) . '</h3>'
			. '<p class="sl-esf-property-page__route-text">' . nl2br( esc_html( $sl_words ) ) . '</p></div>';
	}
}
if ( '' !== $sl_map || '' !== $sl_routes ) {
	$sl_band[] = $sl_section(
		'getting-here',
		$sl_heading( 'getting-here', __( 'Location & getting here', 'blueworx-hiraste-enhancements' ) )
		. $sl_map
		. ( '' !== $sl_routes ? '<div class="sl-esf-property-page__routes">' . $sl_routes . '</div>' : '' )
	);
}

// Drawn here once for the page: the related list added after a property's content (the related switch) sees it has
// been drawn and adds no second one.
$sl_related = SL_ESF_Property_Templates::render_related(
	$sl_id,
	[
		'heading' => __( 'People Also Like', 'blueworx-hiraste-enhancements' ),
		'count'   => 6,
		'columns' => 2,
		'layout'  => 'carousel',
		'id'      => 'related',
	]
);
if ( '' !== $sl_related ) {
	$sl_band[] = $sl_related;
}
if ( $sl_band ) {
	$sl_parts[] = [ 'band', '<div class="sl-esf-property-page__band">' . implode( $sl_line, $sl_band ) . '</div>' ];
}

// The orange line between each part and the next; the photos and Plan Your Stay meet without one, as on live.
$sl_page = '';
$sl_last = '';
foreach ( $sl_parts as $sl_part ) {
	if ( '' !== $sl_last && ! ( 'intro' === $sl_last && 'plan' === $sl_part[0] ) ) {
		$sl_page .= $sl_line;
	}
	$sl_page .= $sl_part[1];
	$sl_last  = $sl_part[0];
}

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
	$sl_main = SL_ESF_Property_Templates::open_classic_header();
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
