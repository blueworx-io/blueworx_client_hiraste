<?php
/**
 * The built-in page for property search results and listings (a destination, a collection, an amenity, or the
 * property archive). Used instead of the Elementor template when its switch is on in Settings > Property templates.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

$sl_kind  = SL_ESF_Property_Templates::request_kind();
$sl_intro = '';

if ( 'search' === $sl_kind ) {
	$sl_text = function_exists( 'sl_esf_get_search_text' ) ? sl_esf_get_search_text() : '';
	if ( '' !== $sl_text ) {
		/* translators: %s is what the visitor searched for. */
		$sl_title = sprintf( __( 'Properties for “%s”', 'blueworx-hiraste-enhancements' ), $sl_text );
	} else {
		$sl_title = __( 'Property search results', 'blueworx-hiraste-enhancements' );
	}
} elseif ( is_tax() ) {
	$sl_title = single_term_title( '', false );
	$sl_intro = term_description();
} else {
	$sl_title = post_type_archive_title( '', false );
	if ( ! $sl_title ) {
		$sl_title = __( 'Properties', 'blueworx-hiraste-enhancements' );
	}
}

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
} else {
	get_header();
}
?>
<main id="sl-esf-main" class="sl-esf-page sl-esf-page--<?php echo esc_attr( $sl_kind ); ?>">
	<header class="sl-esf-page__header">
		<h1 class="sl-esf-page__title"><?php echo esc_html( $sl_title ); ?></h1>
		<?php if ( '' !== trim( wp_strip_all_tags( $sl_intro ) ) ) : ?>
			<div class="sl-esf-page__intro"><?php echo wp_kses_post( $sl_intro ); ?></div>
		<?php endif; ?>
	</header>
	<div class="sl-esf-page__results">
		<?php echo $sl_grid; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?>
	</div>
</main>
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
