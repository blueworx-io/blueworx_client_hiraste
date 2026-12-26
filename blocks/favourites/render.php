<?php
/**
 * The visitor's saved properties, drawn on the server.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

if ( class_exists( 'SL_ESF_Favourites' ) ) {
	echo SL_ESF_Favourites::render_list(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
}
