<?php
/**
 * The hero section, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_title     = SL_ESF_Blocks::text_value( $attributes['title'] ?? '' );
$sl_image_url = SL_ESF_Blocks::text_value( $attributes['imageUrl'] ?? '' );
$sl_image_alt = SL_ESF_Blocks::text_value( $attributes['imageAlt'] ?? '' );

if ( '' === $sl_title . $sl_image_url ) {
	return;
}
?>
<section <?php echo SL_ESF_Blocks::wrapper( 'hiraste-sr hiraste-sr-hero' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<?php if ( '' !== $sl_image_url ) : ?>
		<img class="hiraste-sr-hero__image" src="<?php echo esc_url( $sl_image_url ); ?>" alt="<?php echo esc_attr( $sl_image_alt ); ?>" fetchpriority="high" decoding="async">
	<?php endif; ?>
	<span class="hiraste-sr-hero__shade" aria-hidden="true"></span>
	<?php if ( '' !== $sl_title ) : ?>
		<h1 class="hiraste-sr-hero__title"><?php echo esc_html( $sl_title ); ?></h1>
	<?php endif; ?>
</section>
