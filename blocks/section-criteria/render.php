<?php
/**
 * The three points section, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_heading = SL_ESF_Blocks::text_value( $attributes['heading'] ?? '' );
$sl_closing = SL_ESF_Blocks::text_value( $attributes['closing'] ?? '' );
$sl_signoff = SL_ESF_Blocks::text_value( $attributes['signoff'] ?? '' );

// A point needs a title or some words; an empty one is left out.
$sl_items = array();
foreach ( is_array( $attributes['items'] ?? null ) ? $attributes['items'] : array() as $sl_raw ) {
	if ( ! is_array( $sl_raw ) ) {
		continue;
	}
	$sl_item = array(
		'title' => SL_ESF_Blocks::text_value( $sl_raw['title'] ?? '' ),
		'body'  => SL_ESF_Blocks::text_value( $sl_raw['body'] ?? '' ),
	);
	if ( '' !== $sl_item['title'] . $sl_item['body'] ) {
		$sl_items[] = $sl_item;
	}
}

if ( '' === $sl_heading . $sl_closing . $sl_signoff && ! $sl_items ) {
	return;
}
?>
<section <?php echo SL_ESF_Blocks::wrapper( 'hiraste-sr hiraste-sr-criteria' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<span class="hiraste-sr__line" aria-hidden="true"></span>
	<div class="hiraste-sr__inner hiraste-sr-criteria__inner">
		<?php if ( '' !== $sl_heading ) : ?>
			<h2 class="hiraste-sr__heading hiraste-sr-criteria__heading"><?php echo SL_ESF_Blocks::inline_html( $sl_heading ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></h2>
		<?php endif; ?>
		<?php if ( $sl_items ) : ?>
			<ul class="hiraste-sr-criteria__list" role="list">
				<?php foreach ( $sl_items as $sl_item ) : ?>
					<li class="hiraste-sr-criteria__item">
						<span class="hiraste-sr-criteria__bar" aria-hidden="true"></span>
						<?php if ( '' !== $sl_item['title'] ) : ?>
							<h3 class="hiraste-sr-criteria__title"><?php echo esc_html( wptexturize( $sl_item['title'] ) ); ?></h3>
						<?php endif; ?>
						<?php if ( '' !== $sl_item['body'] ) : ?>
							<p><?php echo SL_ESF_Blocks::inline_html( $sl_item['body'] ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
						<?php endif; ?>
					</li>
				<?php endforeach; ?>
			</ul>
		<?php endif; ?>
		<?php if ( '' !== $sl_closing ) : ?>
			<p class="hiraste-sr-criteria__closing"><?php echo SL_ESF_Blocks::inline_html( $sl_closing ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
		<?php endif; ?>
		<?php if ( '' !== $sl_signoff ) : ?>
			<p class="hiraste-sr__signoff"><?php echo esc_html( $sl_signoff ); ?></p>
		<?php endif; ?>
	</div>
</section>
