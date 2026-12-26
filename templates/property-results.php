<?php
/**
 * The built-in page for property search results and listings (a destination, a collection, an amenity, or the
 * property archive). Used when its switch is on in Settings > Property templates.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

$sl_kind      = SL_ESF_Property_Templates::request_kind();
$sl_intro     = '';
$sl_short     = '';
$sl_secondary = '';
$sl_form      = '';

if ( 'search' === $sl_kind ) {
	// Live heads every search with the same words; the search itself shows in the Where box below.
	$sl_title = __( 'Search Results', 'blueworx-hiraste-enhancements' );
} elseif ( is_tax() ) {
	$sl_title = single_term_title( '', false );
	$sl_intro = term_description();
	$sl_term  = get_queried_object();
	if ( $sl_term instanceof WP_Term ) {
		$sl_short     = trim( (string) sl_esf_field( 'short_description', $sl_term->term_id, 'term' ) );
		$sl_secondary = trim( (string) sl_esf_field( 'secondary_description', $sl_term->term_id, 'term' ) );
	}
	// Live shows the two description fields. The term's own description stands in only when both are empty, so the
	// words are not shown twice.
	if ( '' !== $sl_short || '' !== $sl_secondary ) {
		$sl_intro = '';
	}
} else {
	$sl_title = post_type_archive_title( '', false );
	if ( ! $sl_title ) {
		$sl_title = __( 'Properties', 'blueworx-hiraste-enhancements' );
	}
}

// The search form and the count are drawn before the page head, so their styles and script are known to it.
if ( 'search' === $sl_kind ) {
	$sl_form = SL_ESF_Search_Form::render( [] );
}
$sl_count = do_shortcode( '[tax_post_count]' );

// The grid is drawn first: a page past its last page is a 404, and that is known only once the grid has asked.
$sl_grid = SL_ESF_Property_Templates::render_results();
if ( SL_ESF_Property_Templates::past_last_page() ) {
	global $wp_query;
	$wp_query->set_404();
	status_header( 404 );
	nocache_headers();
}

$sl_block_theme = wp_is_block_theme();
if ( $sl_block_theme ) {
	// The theme's page (its header and footer, and the blocks around them) is drawn before the page head, as WordPress does for its own block templates: a menu
	// block asks for its script while it is drawn, and the head and footer can only print what they know of by then.
	$sl_page = explode( SL_ESF_Property_Templates::MAIN_TOKEN, SL_ESF_Property_Templates::block_theme_markup(), 2 );
	// A block theme has no header.php: draw the page the way its own templates do, around its header and footer parts.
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
	<?php echo $sl_page[0]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- A block theme's own blocks, drawn by WordPress. ?>
	<?php
	$sl_main = true;
} else {
	// A classic theme's header may open the page's main element itself (the Enhance theme's does): the page then goes
	// inside it, so there is one main element.
	$sl_main = SL_ESF_Property_Templates::open_classic_header();
}

$sl_tag = $sl_main ? 'main' : 'div';
printf( '<%1$s id="sl-esf-main" class="sl-esf-page sl-esf-page--%2$s">', $sl_tag, esc_attr( $sl_kind ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two fixed tags.
?>
	<?php
	$sl_header_image = SL_ESF_Property_Templates::header_image_id();
	$sl_header_class = 'sl-esf-page__header' . ( $sl_header_image ? ' sl-esf-page__header--picture' : '' );
	$sl_divider      = class_exists( 'SL_ESF_Divider' ) ? SL_ESF_Divider::markup() : '';
	?>
	<header class="<?php echo esc_attr( $sl_header_class ); ?>">
		<?php
		if ( $sl_header_image ) {
			echo wp_get_attachment_image( $sl_header_image, 'full', false, [ 'class' => 'sl-esf-page__header-image', 'alt' => '', 'fetchpriority' => 'high' ] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by WordPress.
		}
		?>
		<h1 class="sl-esf-page__title"><?php echo esc_html( $sl_title ); ?></h1>
	</header>
	<?php
	// As live: under the picture, a long orange line down to the words (two lines on a listing; a search has its form here instead).
	if ( '' === $sl_form && '' !== $sl_divider ) {
		echo '<div class="sl-esf-page__line sl-esf-page__line--long">' . $sl_divider . $sl_divider . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Fixed markup.
	}
	?>
	<div class="sl-esf-page__intro">
		<?php if ( '' !== $sl_form ) : ?>
			<div class="sl-esf-page__search"><?php echo $sl_form; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?></div>
		<?php endif; ?>
		<?php if ( '' !== $sl_short ) : ?>
			<p class="sl-esf-page__short"><?php echo nl2br( esc_html( $sl_short ) ); ?></p>
		<?php endif; ?>
		<?php if ( '' !== $sl_secondary ) : ?>
			<p class="sl-esf-page__secondary"><?php echo nl2br( esc_html( $sl_secondary ) ); ?></p>
		<?php endif; ?>
		<?php if ( '' !== trim( wp_strip_all_tags( $sl_intro ) ) ) : ?>
			<div class="sl-esf-page__description"><?php echo wp_kses_post( $sl_intro ); ?></div>
		<?php endif; ?>
		<?php if ( '' !== $sl_count ) : ?>
			<div class="sl-esf-page__count"><?php echo $sl_count; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?></div>
		<?php endif; ?>
	</div>
	<?php
	if ( '' !== $sl_divider ) {
		echo '<div class="sl-esf-page__line">' . $sl_divider . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Fixed markup.
	}
	?>
	<div class="sl-esf-page__results">
		<?php echo $sl_grid; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?>
	</div>
<?php printf( '</%s>', $sl_tag ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- One of two fixed tags. ?>
<?php
if ( $sl_block_theme ) {
	?>
	<?php echo $sl_page[1] ?? ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- A block theme's own blocks, drawn by WordPress. ?>
</div>
<?php wp_footer(); ?>
</body>
</html>
	<?php
} else {
	get_footer();
}
