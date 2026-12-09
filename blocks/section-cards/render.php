<?php
/**
 * The photo cards section, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

// A card needs its words and its address; a card missing either is left out, and no cards means no section.
$sl_cards = array();
foreach ( is_array( $attributes['cards'] ?? null ) ? $attributes['cards'] : array() as $sl_raw ) {
	if ( ! is_array( $sl_raw ) ) {
		continue;
	}
	$sl_card = array(
		'label'    => SL_ESF_Blocks::text_value( $sl_raw['label'] ?? '' ),
		'url'      => SL_ESF_Blocks::text_value( $sl_raw['url'] ?? '' ),
		'imageUrl' => SL_ESF_Blocks::image_url( $sl_raw['imageUrl'] ?? '' ),
		'imageAlt' => SL_ESF_Blocks::text_value( $sl_raw['imageAlt'] ?? '' ),
	);
	if ( '' !== $sl_card['label'] && '' !== $sl_card['url'] ) {
		$sl_cards[] = $sl_card;
	}
}

if ( ! $sl_cards ) {
	return;
}
?>
<section <?php echo SL_ESF_Blocks::wrapper( 'hiraste-sr hiraste-sr-cards' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<span class="hiraste-sr__line" aria-hidden="true"></span>
	<div class="hiraste-sr-cards__band">
		<div class="hiraste-sr__inner">
			<ul class="hiraste-sr-cards__list" role="list">
				<?php foreach ( $sl_cards as $sl_card ) : ?>
					<li>
						<a class="hiraste-sr-cards__card" href="<?php echo esc_url( $sl_card['url'] ); ?>">
							<?php if ( '' !== $sl_card['imageUrl'] ) : ?>
								<span class="hiraste-sr-cards__photo"><img class="hiraste-sr-cards__image" title="" src="<?php echo esc_url( $sl_card['imageUrl'] ); ?>" alt="<?php echo esc_attr( $sl_card['imageAlt'] ); ?>" loading="lazy" decoding="async"></span>
							<?php endif; ?>
							<span class="hiraste-sr-cards__label"><?php echo esc_html( $sl_card['label'] ); ?></span>
						</a>
					</li>
				<?php endforeach; ?>
			</ul>
		</div>
	</div>
</section>
