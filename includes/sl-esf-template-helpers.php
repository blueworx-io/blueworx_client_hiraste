<?php
/**
 * Shared helpers for the widgets that render Elementor Loop Item templates.
 *
 * - One lookup per template slug per request, instead of one query per widget.
 * - A guard so a template can never render itself (directly, or through a
 *   widget it contains). Without it, a loop item that holds a results or
 *   related widget pointing back at its own template keeps rendering until
 *   the server gives up.
 */

if ( ! defined( 'ABSPATH' ) ) exit;

/**
 * The Elementor template id for a slug, or 0. Looked up once per request.
 */
function sl_esf_get_template_id_by_slug( $slug ) {
	static $ids = [];

	$slug = sanitize_title( $slug );
	if ( $slug === '' ) {
		return 0;
	}

	if ( ! isset( $ids[ $slug ] ) ) {
		$found = get_posts( [
			'name'                   => $slug,
			'post_type'              => 'elementor_library',
			'post_status'            => [ 'publish', 'private' ],
			'posts_per_page'         => 1,
			'fields'                 => 'ids',
			'no_found_rows'          => true,
			'update_post_meta_cache' => false,
			'update_post_term_cache' => false,
		] );

		$ids[ $slug ] = ! empty( $found ) ? absint( $found[0] ) : 0;
	}

	return $ids[ $slug ];
}

/**
 * Render an Elementor template, or return '' when it is already being rendered
 * further up (the template contains a widget that points back at itself).
 *
 * @param int  $template_id Template to render.
 * @param bool $with_css    Whether to print the template's CSS with it.
 */
function sl_esf_render_elementor_template( $template_id, $with_css = true ) {
	static $active = [];

	$template_id = absint( $template_id );
	if ( ! $template_id || isset( $active[ $template_id ] ) ) {
		return '';
	}

	if ( ! class_exists( '\Elementor\Plugin' ) || empty( \Elementor\Plugin::$instance->frontend ) ) {
		return '';
	}

	$active[ $template_id ] = true;
	try {
		return \Elementor\Plugin::$instance->frontend->get_builder_content_for_display( $template_id, $with_css );
	} finally {
		unset( $active[ $template_id ] );
	}
}
