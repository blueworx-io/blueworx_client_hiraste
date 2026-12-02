<?php
/**
 * The enquiry form section, drawn on the server. The form itself is a SureForms form, so its entries and its
 * notification email are SureForms'.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_heading = SL_ESF_Blocks::text_value( $attributes['heading'] ?? '' );
$sl_intro   = SL_ESF_Blocks::text_value( $attributes['intro'] ?? '' );

// The form this section was pointed at, or the one the plugin made; either must be a published SureForms form.
$sl_form_id = (int) ( $attributes['formId'] ?? 0 );
if ( $sl_form_id <= 0 || SL_ESF_List_With_Us_Form::POST_TYPE !== get_post_type( $sl_form_id ) || 'publish' !== get_post_status( $sl_form_id ) ) {
	$sl_form_id = SL_ESF_List_With_Us_Form::form_id();
}
$sl_form = ( $sl_form_id > 0 && SL_ESF_List_With_Us_Form::is_available() ) ? do_shortcode( '[sureforms id="' . $sl_form_id . '" show_title="true"]' ) : '';

if ( '' === $sl_heading . $sl_intro . $sl_form ) {
	return;
}
?>
<section <?php echo SL_ESF_Blocks::wrapper( 'hiraste-sr hiraste-sr-form' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by core. ?>>
	<span class="hiraste-sr__line" aria-hidden="true"></span>
	<div class="hiraste-sr__inner hiraste-sr-form__inner">
		<div class="hiraste-sr-form__box">
			<?php if ( '' !== $sl_heading ) : ?>
				<h2 class="hiraste-sr__heading hiraste-sr-form__heading"><?php echo SL_ESF_Blocks::inline_html( $sl_heading ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></h2>
			<?php endif; ?>
			<?php if ( '' !== $sl_intro ) : ?>
				<p class="hiraste-sr-form__intro"><?php echo SL_ESF_Blocks::inline_html( $sl_intro ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Filtered by wp_kses. ?></p>
			<?php endif; ?>
			<?php if ( '' !== $sl_form ) : ?>
				<div class="hiraste-sr-form__form"><?php echo $sl_form; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- SureForms' own markup. ?></div>
			<?php elseif ( current_user_can( 'edit_pages' ) ) : ?>
				<p class="hiraste-sr-form__notice"><?php echo esc_html__( 'The enquiry form is not showing. Check that the SureForms plugin is switched on and that the "List With Us enquiry" form is published in SureForms.', 'blueworx-hiraste-enhancements' ); ?></p>
			<?php endif; ?>
		</div>
	</div>
</section>
