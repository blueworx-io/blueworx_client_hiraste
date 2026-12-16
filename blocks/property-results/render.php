<?php
/**
 * The property results, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 *
 * @var array $attributes The block's attributes.
 */

defined( 'ABSPATH' ) || exit;

$sl_html = SL_ESF_Property_Templates::render_results( is_array( $attributes ) ? $attributes : array() );
echo '<div ' . get_block_wrapper_attributes() . '>' . $sl_html . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
