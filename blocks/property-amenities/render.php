<?php
/**
 * The amenities of the property being shown, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_a = is_array( $attributes ) ? $attributes : array();
$sl_p = (int) get_the_ID();

if ( $sl_p ) {
	echo SL_ESF_Property_Sections::amenities( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
		$sl_p,
		array(
			'limit'      => $sl_a['limit'] ?? 0,
			'columns'    => $sl_a['columns'] ?? 3,
			'more_link'  => $sl_a['moreLink'] ?? '',
			'more_label' => $sl_a['moreLabel'] ?? '',
		)
	);
}
