<?php
/**
 * The page sizes the site CSS uses (assets/sl-esf-pages.css), on every page and in the block editor.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Pages_Style {

	public function __construct() {
		add_action( 'wp_enqueue_scripts', array( $this, 'enqueue' ) );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue' ) );
	}

	public function enqueue(): void {
		wp_enqueue_style( 'sl-esf-pages', SL_ESF_PLUGIN_URL . 'assets/sl-esf-pages.css', array(), SL_ESF_VERSION );
	}
}
