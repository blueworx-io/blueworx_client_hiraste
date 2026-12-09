<?php
/**
 * The wide photo section, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_image_url = SL_ESF_Blocks::image_url( $attributes['imageUrl'] ?? '' );
$sl_image_alt = SL_ESF_Blocks::text_value( $attributes['imageAlt'] ?? '' );
// The orange line above the photo is drawn unless the layout turned it off.
$sl_line      = false !== ( $attributes['line'] ?? true );

if ( '' === $sl_image_url ) {
	return;
}
?>
<section <?php echo SL_ESF_Blocks::wrapper( 'hiraste-sr hiraste-sr-photo' . ( $sl_line ? '' : ' hiraste-sr-photo--bare' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<?php if ( $sl_line ) : ?>
		<span class="hiraste-sr__line" aria-hidden="true"></span>
	<?php endif; ?>
	<div class="hiraste-sr__inner">
		<img class="hiraste-sr-photo__image" title="" src="<?php echo esc_url( $sl_image_url ); ?>" alt="<?php echo esc_attr( $sl_image_alt ); ?>" loading="lazy" decoding="async">
	</div>
</section>
