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
 * Whether a template is being rendered further up right now. Widgets ask this
 * before querying anything, so a widget inside the template it points at stops
 * at once instead of building a grid of its own inside every card.
 *
 * @param int       $template_id Template to check.
 * @param bool|null $state       true marks it as being rendered, false clears it, null only asks.
 */
function sl_esf_template_is_rendering( $template_id, $state = null ) {
	static $active = [];

	$template_id = absint( $template_id );
	if ( $state === true ) {
		$active[ $template_id ] = true;
	} elseif ( $state === false ) {
		unset( $active[ $template_id ] );
	}

	return isset( $active[ $template_id ] );
}

/**
 * Render an Elementor template, or return '' when it is already being rendered
 * further up (the template contains a widget that points back at itself).
 *
 * @param int  $template_id Template to render.
 * @param bool $with_css    Whether to print the template's CSS with it.
 */
function sl_esf_render_elementor_template( $template_id, $with_css = true ) {
	$template_id = absint( $template_id );
	if ( ! $template_id || sl_esf_template_is_rendering( $template_id ) ) {
		return '';
	}

	if ( ! class_exists( '\Elementor\Plugin' ) || empty( \Elementor\Plugin::$instance->frontend ) ) {
		return '';
	}

	sl_esf_template_is_rendering( $template_id, true );
	try {
		return \Elementor\Plugin::$instance->frontend->get_builder_content_for_display( $template_id, $with_css );
	} finally {
		sl_esf_template_is_rendering( $template_id, false );
	}
}

/**
 * Print one "how many" drop-down of the search form (guests, units), always with its own label so a
 * screen reader can say what it is for.
 *
 * @param string $id        The drop-down's ID; the label points at it.
 * @param string $name      The field name sent with the search.
 * @param string $label     The visible label.
 * @param string $any_label The first option, which means no limit.
 * @param int    $max       The highest number offered.
 * @param string $singular  What one of them is called, such as "Guest".
 * @param string $plural    What several are called, such as "Guests".
 * @param int    $selected  The number chosen to begin with.
 */
function sl_esf_render_count_select( $id, $name, $label, $any_label, $max, $singular, $plural, $selected = 0 ) {
	?>
	<div class="sl-esf__field sl-esf__field--select">
		<label class="sl-esf__label" for="<?php echo esc_attr( $id ); ?>"><?php echo esc_html( $label ); ?></label>
		<select id="<?php echo esc_attr( $id ); ?>" class="sl-esf__select" name="<?php echo esc_attr( $name ); ?>">
			<option value=""><?php echo esc_html( $any_label ); ?></option>
			<?php for ( $i = 1; $i <= $max; $i++ ) : ?>
				<option value="<?php echo esc_attr( $i ); ?>" <?php selected( $i, (int) $selected ); ?>>
					<?php echo esc_html( $i . ' ' . ( 1 === $i ? $singular : $plural ) ); ?>
				</option>
			<?php endfor; ?>
		</select>
	</div>
	<?php
}
