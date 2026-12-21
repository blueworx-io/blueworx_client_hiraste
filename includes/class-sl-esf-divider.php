<?php
/**
 * The vertical divider between sections, drawn with CSS.
 *
 * The site's divider was a shared Elementor global widget (template 446): a picture of a horizontal line
 * turned 90 degrees with CSS fixes. Wherever Elementor would draw that widget, this prints a plain CSS line instead
 * in the same orange, 2px wide and 160px tall as the lines on the plugin's own section blocks.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Replaces the Elementor divider widget with a CSS line.
 */
final class SL_ESF_Divider {

	/**
	 * The Elementor template ids of the divider widget on this site.
	 *
	 * @var int[]
	 */
	const TEMPLATE_IDS = array( 446 );

	public function __construct() {
		add_action( 'wp_enqueue_scripts', array( $this, 'enqueue_assets' ) );
		add_filter( 'elementor/frontend/widget/should_render', array( $this, 'swap_widget' ), 10, 2 );
	}

	/**
	 * The template ids to swap. Filterable so another site can name its own.
	 *
	 * @return int[]
	 */
	public static function template_ids() {
		$ids = apply_filters( 'sl_esf_divider_template_ids', self::TEMPLATE_IDS );
		return array_values( array_filter( array_map( 'absint', (array) $ids ) ) );
	}

	/**
	 * The CSS line.
	 *
	 * @return string
	 */
	public static function markup() {
		return '<div class="sl-esf-divider" role="presentation"></div>';
	}

	/**
	 * Whether an Elementor widget is the shared divider widget.
	 *
	 * @param object $widget An Elementor widget.
	 * @return bool
	 */
	public static function is_divider_widget( $widget ) {
		if ( ! is_object( $widget ) ) {
			return false;
		}
		$id = 0;
		if ( is_callable( array( $widget, 'get_data' ) ) ) {
			$id = absint( $widget->get_data( 'templateID' ) );
		}
		if ( ! $id && is_callable( array( $widget, 'get_settings' ) ) ) {
			$id = absint( $widget->get_settings( 'templateID' ) );
		}
		return $id && in_array( $id, self::template_ids(), true );
	}

	/**
	 * Elementor asks "should this widget be drawn?" before it draws one. For the divider widget the answer is no:
	 * the CSS line is printed in its place. Elementor Pro's global widget hands its drawing to an inner copy of the
	 * original widget, so it is the global widget itself (which carries the template id) that is caught here, before
	 * any of its wrapper (and the turn and size fixes set on it) is printed. The Elementor editor is left alone,
	 * so the widget can still be found and managed there.
	 *
	 * @param bool   $should_render Whether Elementor will draw the widget.
	 * @param object $widget        The Elementor widget.
	 * @return bool
	 */
	public function swap_widget( $should_render, $widget ) {
		if ( ! $should_render || ! self::is_divider_widget( $widget ) || self::in_editor() ) {
			return $should_render;
		}
		// A fixed string with no input in it.
		echo self::markup(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		return false;
	}

	/**
	 * Whether Elementor's editor or preview is drawing the page.
	 *
	 * @return bool
	 */
	private static function in_editor() {
		if ( ! class_exists( '\Elementor\Plugin' ) || empty( \Elementor\Plugin::$instance->editor ) ) {
			return false;
		}
		$editor = \Elementor\Plugin::$instance->editor;
		return is_callable( array( $editor, 'is_edit_mode' ) ) && $editor->is_edit_mode();
	}

	public function enqueue_assets() {
		wp_enqueue_style(
			'sl-esf-divider',
			SL_ESF_PLUGIN_URL . 'assets/sl-esf-divider.css',
			array(),
			SL_ESF_VERSION
		);
	}
}
