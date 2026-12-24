<?php
/**
 * The property search form, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_a = is_array( $attributes ) ? $attributes : array();

echo SL_ESF_Search_Form::render( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
	array(
		'placeholder_destination' => $sl_a['placeholder'] ?? null,
		'search_button_label'     => $sl_a['buttonLabel'] ?? null,
		'max_units'               => $sl_a['maxUnits'] ?? null,
		'default_units'           => $sl_a['defaultUnits'] ?? null,
		'default_guests'          => $sl_a['defaultGuests'] ?? null,
		'advanced_label'          => $sl_a['advancedLabel'] ?? null,
		'form_action'             => $sl_a['action'] ?? null,
	)
);
