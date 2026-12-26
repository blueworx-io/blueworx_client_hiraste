<?php
/**
 * Destinations or collections as a grid or carousel, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_a = is_array( $attributes ) ? $attributes : array();

echo SL_ESF_Term_Grid::render( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
	array(
		'taxonomy'         => $sl_a['taxonomy'] ?? 'destinations',
		'layout'           => $sl_a['layout'] ?? 'grid',
		'count'            => $sl_a['count'] ?? 20,
		'columns'          => $sl_a['columns'] ?? 3,
		'autoplay'         => $sl_a['autoplay'] ?? 0,
		'show_description' => $sl_a['showDescription'] ?? true,
		'button_label'     => $sl_a['buttonLabel'] ?? '',
	)
);
