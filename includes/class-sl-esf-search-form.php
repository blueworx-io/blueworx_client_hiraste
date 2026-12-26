<?php
/**
 * The property search form, drawn in code so the Elementor widget and the block share one copy.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Search_Form {

	/**
	 * The settings and what each is when not given. Named as the Elementor widget names them.
	 *
	 * @return array
	 */
	public static function defaults(): array {
		return [
			'placeholder_destination' => __( 'Where would you like to go?', 'blueworx-hiraste-enhancements' ),
			'search_button_label'     => __( 'SEARCH', 'blueworx-hiraste-enhancements' ),
			'max_units'               => 10,
			'default_units'           => 0,
			'default_guests'          => 0,
			'advanced_label'          => __( 'Advanced Search', 'blueworx-hiraste-enhancements' ),
			'form_action'             => '/',
		];
	}

	/**
	 * Makes sure the script and style are on the page (they are registered on init).
	 */
	public static function enqueue(): void {
		wp_enqueue_script( 'sl-esf-frontend' );
		wp_enqueue_style( 'sl-esf-frontend' );
	}

	/**
	 * Draws the search form.
	 *
	 * @param array $settings placeholder_destination, search_button_label, max_units (1-20), default_units (0-10),
	 *                        default_guests (0-50), advanced_label, form_action; and optionally uid (the element id).
	 */
	public static function render( array $settings ): string {
		self::enqueue();

		$settings = array_merge( self::defaults(), array_filter( $settings, static function ( $value ) {
			return null !== $value;
		} ) );

		$uid    = ! empty( $settings['uid'] ) ? sanitize_html_class( (string) $settings['uid'] ) : wp_unique_id( 'sl-esf-' );
		$action = trim( (string) $settings['form_action'] );

		$max_units      = max( 1, min( (int) $settings['max_units'], 20 ) );
		$default_units  = max( 0, min( (int) $settings['default_units'], $max_units ) );
		$default_guests = max( 0, min( (int) $settings['default_guests'], 50 ) );

		$destination_placeholder = trim( (string) $settings['placeholder_destination'] );
		if ( '' === $destination_placeholder ) {
			$destination_placeholder = self::defaults()['placeholder_destination'];
		}
		$where_value = function_exists( 'sl_esf_get_search_text' ) ? sl_esf_get_search_text() : '';

		$dest_terms = get_terms( [
			'taxonomy'   => 'destinations',
			'hide_empty' => false,
		] );
		if ( is_wp_error( $dest_terms ) ) {
			$dest_terms = [];
		}

		ob_start();
		?>
	<div class="sl-esf" id="<?php echo esc_attr( $uid ); ?>"
		 data-max-units="<?php echo esc_attr( $max_units ); ?>"
		 data-default-units="<?php echo esc_attr( $default_units ); ?>"
		 data-default-guests="<?php echo esc_attr( $default_guests ); ?>"
		 data-suggest-url="<?php echo esc_url( rest_url( 'sl-esf/v1/suggest' ) ); ?>">

		<form class="sl-esf__form" method="GET" action="<?php echo esc_url( $action ?: '/' ); ?>">
			<!-- Required by WP core search -->
			<input type="hidden" name="post_type" value="property" />

			<div class="sl-esf__basic">
				<div class="sl-esf__field sl-esf__field--destination sl-esf__field--where">
					<label class="sl-esf__label" for="<?php echo esc_attr( $uid ); ?>-where">Where</label>
					<!-- WP search needs 's' to be a search request; it matches destination and property names. -->
					<input type="search" id="<?php echo esc_attr( $uid ); ?>-where" class="sl-esf__select sl-esf__select--text" name="s"
						   value="<?php echo esc_attr( $where_value ); ?>"
						   placeholder="<?php echo esc_attr( $destination_placeholder ); ?>"
						   autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false"
						   aria-controls="<?php echo esc_attr( $uid ); ?>-suggest" data-sl-esf-where />
					<div class="sl-esf__suggest" id="<?php echo esc_attr( $uid ); ?>-suggest" role="listbox" hidden data-sl-esf-suggest></div>
				</div>

				<?php
				sl_esf_render_count_select( $uid . '-guests', 'guests', __( 'Guests', 'blueworx-hiraste-enhancements' ), __( 'Any Guests', 'blueworx-hiraste-enhancements' ), 50, __( 'Guest', 'blueworx-hiraste-enhancements' ), __( 'Guests', 'blueworx-hiraste-enhancements' ), $default_guests );
				sl_esf_render_count_select( $uid . '-units', 'units', __( 'Units', 'blueworx-hiraste-enhancements' ), __( 'Any Units', 'blueworx-hiraste-enhancements' ), $max_units, __( 'Unit', 'blueworx-hiraste-enhancements' ), __( 'Units', 'blueworx-hiraste-enhancements' ), $default_units );
				?>

				<div class="sl-esf__field sl-esf__field--submit">
					<button class="sl-esf__button" type="submit" name="submit">
						<?php echo esc_html( $settings['search_button_label'] ); ?>
					</button>
					<button class="sl-esf__button" type="button" data-sl-esf-clear>Clear</button>
				</div>
			</div>

			<div class="sl-esf__advanced">
				<button type="button" class="sl-esf__advanced-toggle" aria-expanded="false">
					<span class="sl-esf__advanced-title"><?php echo esc_html( $settings['advanced_label'] ); ?></span>
					<span class="sl-esf__advanced-meta" data-sl-esf-advanced-meta>0 filters set</span>
				</button>

				<div class="sl-esf__advanced-panel" hidden>
					<div class="sl-esf__advanced-section">
						<div class="sl-esf__section-header">
							<h3 class="sl-esf__section-title">Units</h3>
							<button type="button" class="sl-esf__link" data-sl-esf-add-unit>+ Add unit</button>
						</div>

						<div class="sl-esf__units" data-sl-esf-units></div>
						<input type="hidden" id="<?php echo esc_attr( $uid ); ?>-unit-boxes" name="unit_boxes" data-sl-esf-unit-boxes value="" />
					</div>

					<div class="sl-esf__advanced-section">
						<h3 class="sl-esf__section-title">Destinations</h3>
						<div class="sl-esf__pill-grid">
							<?php foreach ( $dest_terms as $t ) : ?>
								<label class="sl-esf__check">
									<input type="checkbox" name="destinations[]" value="<?php echo esc_attr( $t->term_id ); ?>">
									<?php echo esc_html( $t->name ); ?>
								</label>
							<?php endforeach; ?>
						</div>
					</div>

					<div class="sl-esf__advanced-section">
						<h3 class="sl-esf__section-title">Collections</h3>
						<div class="sl-esf__pill-grid">
							<?php
								$col_terms = get_terms([ 'taxonomy' => 'collections', 'hide_empty' => false ]);
								if ( ! is_wp_error( $col_terms ) ) :
									foreach ( $col_terms as $t ) :
							?>
								<label class="sl-esf__check">
									<input type="checkbox" name="collections[]" value="<?php echo esc_attr( $t->term_id ); ?>">
									<?php echo esc_html( $t->name ); ?>
								</label>
							<?php
									endforeach;
								endif;
							?>
						</div>
					</div>

					<div class="sl-esf__advanced-section">
						<h3 class="sl-esf__section-title">Amenities</h3>
						<div class="sl-esf__pill-grid">
							<?php
								$am_terms = get_terms([ 'taxonomy' => 'amenities', 'hide_empty' => false ]);
								if ( ! is_wp_error( $am_terms ) ) :
									foreach ( $am_terms as $t ) :
							?>
								<label class="sl-esf__check">
									<input type="checkbox" name="amenities[]" value="<?php echo esc_attr( $t->term_id ); ?>">
									<?php echo esc_html( $t->name ); ?>
								</label>
							<?php
									endforeach;
								endif;
							?>
						</div>
					</div>

				</div>
			</div>
		</form>

		<template data-sl-esf-unit-template>
			<div class="sl-esf__unit" data-sl-esf-unit>
				<div class="sl-esf__unit-head">
					<div class="sl-esf__unit-title">Unit <span data-sl-esf-unit-number></span></div>
					<button type="button" class="sl-esf__icon-btn" aria-label="Remove unit" data-sl-esf-remove-unit>&times;</button>
				</div>
				<div class="sl-esf__unit-body">
					<div class="sl-esf__counter">
						<div class="sl-esf__counter-label">Sleeps</div>
						<div class="sl-esf__counter-ui" data-sl-esf-counter="sleeps">
							<button type="button" class="sl-esf__counter-btn" data-sl-esf-minus>-</button>
							<div class="sl-esf__counter-value" data-sl-esf-value data-min="1" data-max="20">2</div>
							<button type="button" class="sl-esf__counter-btn" data-sl-esf-plus>+</button>
						</div>
					</div>
					<div class="sl-esf__counter">
						<div class="sl-esf__counter-label">Bedrooms</div>
						<div class="sl-esf__counter-ui" data-sl-esf-counter="bedrooms">
							<button type="button" class="sl-esf__counter-btn" data-sl-esf-minus>-</button>
							<div class="sl-esf__counter-value" data-sl-esf-value data-min="0" data-max="20">1</div>
							<button type="button" class="sl-esf__counter-btn" data-sl-esf-plus>+</button>
						</div>
					</div>
				</div>
			</div>
		</template>

	</div>
		<?php
		return (string) ob_get_clean();
	}
}
