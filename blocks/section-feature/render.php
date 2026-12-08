<?php
/**
 * The photo and text section, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_eyebrow    = SL_ESF_Blocks::text_value( $attributes['eyebrow'] ?? '' );
$sl_heading    = SL_ESF_Blocks::text_value( $attributes['heading'] ?? '' );
$sl_highlight  = SL_ESF_Blocks::text_value( $attributes['highlight'] ?? '' );
$sl_list_label = SL_ESF_Blocks::text_value( $attributes['listLabel'] ?? '' );
$sl_paragraphs = SL_ESF_Blocks::text_list( $attributes['paragraphs'] ?? array() );
$sl_bullets    = SL_ESF_Blocks::text_list( $attributes['bullets'] ?? array() );
$sl_image_url  = SL_ESF_Blocks::image_url( $attributes['imageUrl'] ?? '' );
$sl_image_alt  = SL_ESF_Blocks::text_value( $attributes['imageAlt'] ?? '' );
$sl_photo_side = 'right' === ( $attributes['photoSide'] ?? '' ) ? 'right' : 'left';
$sl_band       = ! empty( $attributes['band'] );
$sl_height     = max( 100, min( 1000, (int) ( $attributes['photoHeight'] ?? 442 ) ) );

$sl_has_text = $sl_paragraphs || $sl_bullets || '' !== $sl_highlight . $sl_list_label;

if ( '' === $sl_eyebrow . $sl_heading . $sl_image_url && ! $sl_has_text ) {
	return;
}

$sl_classes = 'hiraste-sr hiraste-sr-feature hiraste-sr-feature--photo-' . $sl_photo_side . ( $sl_band ? ' hiraste-sr-feature--band' : '' );

// The photo and the words are drawn separately, so the layout can put either one first.
ob_start();
if ( '' !== $sl_image_url ) :
	?>
	<div class="hiraste-sr-feature__photo" style="aspect-ratio: 616 / <?php echo (int) $sl_height; ?>;">
		<img class="hiraste-sr-feature__image" title="" src="<?php echo esc_url( $sl_image_url ); ?>" alt="<?php echo esc_attr( $sl_image_alt ); ?>" loading="lazy" decoding="async">
	</div>
	<?php
endif;
$sl_photo = ob_get_clean();

ob_start();
if ( $sl_has_text ) :
	?>
	<div class="hiraste-sr-feature__text">
		<?php foreach ( $sl_paragraphs as $sl_paragraph ) : ?>
			<p><?php echo SL_ESF_Blocks::inline_html( $sl_paragraph ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
		<?php endforeach; ?>
		<?php if ( '' !== $sl_highlight ) : ?>
			<p class="hiraste-sr__strong"><?php echo SL_ESF_Blocks::inline_html( $sl_highlight ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
		<?php endif; ?>
		<?php if ( '' !== $sl_list_label ) : ?>
			<p class="hiraste-sr__strong"><?php echo SL_ESF_Blocks::inline_html( $sl_list_label ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
		<?php endif; ?>
		<?php if ( $sl_bullets ) : ?>
			<ul class="hiraste-sr-feature__list">
				<?php foreach ( $sl_bullets as $sl_bullet ) : ?>
					<li><?php echo SL_ESF_Blocks::inline_html( $sl_bullet ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
	</div>
	<?php
endif;
$sl_text = ob_get_clean();
?>
<section <?php echo SL_ESF_Blocks::wrapper( $sl_classes ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<span class="hiraste-sr__line" aria-hidden="true"></span>
	<div class="hiraste-sr-feature__band">
		<div class="hiraste-sr__inner">
			<?php if ( '' !== $sl_eyebrow ) : ?>
				<p class="hiraste-sr__eyebrow"><?php echo esc_html( $sl_eyebrow ); ?></p>
			<?php endif; ?>
			<?php if ( '' !== $sl_heading ) : ?>
				<h2 class="hiraste-sr__heading"><?php echo SL_ESF_Blocks::inline_html( $sl_heading ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></h2>
			<?php endif; ?>
			<div class="hiraste-sr-feature__columns">
				<?php echo 'left' === $sl_photo_side ? $sl_photo . $sl_text : $sl_text . $sl_photo; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Both halves are escaped above. ?>
			</div>
		</div>
	</div>
</section>
