<?php
/**
 * The wide photo section, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_image_url = SL_ESF_Blocks::text_value( $attributes['imageUrl'] ?? '' );
$sl_image_alt = SL_ESF_Blocks::text_value( $attributes['imageAlt'] ?? '' );

if ( '' === $sl_image_url ) {
	return;
}
?>
<section <?php echo SL_ESF_Blocks::wrapper( 'hiraste-sr hiraste-sr-photo' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<span class="hiraste-sr__line" aria-hidden="true"></span>
	<div class="hiraste-sr__inner">
		<img class="hiraste-sr-photo__image" src="<?php echo esc_url( $sl_image_url ); ?>" alt="<?php echo esc_attr( $sl_image_alt ); ?>" loading="lazy" decoding="async">
	</div>
</section>
