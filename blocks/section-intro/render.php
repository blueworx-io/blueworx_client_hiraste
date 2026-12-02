<?php
/**
 * The intro section, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_eyebrow    = SL_ESF_Blocks::text_value( $attributes['eyebrow'] ?? '' );
$sl_heading    = SL_ESF_Blocks::text_value( $attributes['heading'] ?? '' );
$sl_lead       = SL_ESF_Blocks::text_value( $attributes['lead'] ?? '' );
$sl_signoff    = SL_ESF_Blocks::text_value( $attributes['signoff'] ?? '' );
$sl_paragraphs = SL_ESF_Blocks::text_list( $attributes['paragraphs'] ?? array() );

if ( '' === $sl_eyebrow . $sl_heading . $sl_lead . $sl_signoff && ! $sl_paragraphs ) {
	return;
}
?>
<section <?php echo SL_ESF_Blocks::wrapper( 'hiraste-sr hiraste-sr-intro' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<span class="hiraste-sr__line" aria-hidden="true"></span>
	<div class="hiraste-sr__inner hiraste-sr-intro__inner">
		<?php if ( '' !== $sl_eyebrow ) : ?>
			<p class="hiraste-sr__eyebrow"><?php echo esc_html( $sl_eyebrow ); ?></p>
		<?php endif; ?>
		<?php if ( '' !== $sl_heading ) : ?>
			<h2 class="hiraste-sr__heading"><?php echo SL_ESF_Blocks::inline_html( $sl_heading ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></h2>
		<?php endif; ?>
		<?php if ( $sl_paragraphs || '' !== $sl_lead ) : ?>
			<div class="hiraste-sr-intro__text">
				<?php foreach ( $sl_paragraphs as $sl_paragraph ) : ?>
					<p><?php echo SL_ESF_Blocks::inline_html( $sl_paragraph ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
				<?php endforeach; ?>
				<?php if ( '' !== $sl_lead ) : ?>
					<p class="hiraste-sr__lead"><?php echo SL_ESF_Blocks::inline_html( $sl_lead ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
				<?php endif; ?>
			</div>
		<?php endif; ?>
		<?php if ( '' !== $sl_signoff ) : ?>
			<p class="hiraste-sr__signoff"><?php echo esc_html( $sl_signoff ); ?></p>
		<?php endif; ?>
	</div>
</section>
