<?php
/**
 * The related properties, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_html = SL_ESF_Property_Templates::render_related( 0, is_array( $attributes ) ? $attributes : array() );
if ( '' !== $sl_html ) {
	echo '<div ' . get_block_wrapper_attributes() . '>' . $sl_html . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
}
