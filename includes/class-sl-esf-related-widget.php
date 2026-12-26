<?php
if ( ! defined( 'ABSPATH' ) ) exit;

use Elementor\Controls_Manager;
use Elementor\Widget_Base;

class SL_ESF_Related_Widget extends Widget_Base {

	private $rendered_template_css = [];

	public function get_name() { return 'sl_esf_property_related_items'; }
	public function get_title() { return __( 'Property Related Items', 'blueworx-hiraste-enhancements' ); }
	public function get_icon() { return 'eicon-posts-grid'; }
	public function get_categories() { return [ 'general' ]; }
	public function get_script_depends() { return [ 'sl-esf-frontend' ]; }
	public function get_style_depends() { return [ 'sl-esf-frontend' ]; }

	protected function register_controls() {
		$this->start_controls_section(
			'section_content',
			[
				'label' => __( 'Related Items', 'blueworx-hiraste-enhancements' ),
				'tab'   => Controls_Manager::TAB_CONTENT,
			]
		);

		$this->add_control(
			'related_type',
			[
				'label'   => __( 'Show', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::SELECT,
				'options' => [
					'reviews'   => __( 'Reviews', 'blueworx-hiraste-enhancements' ),
					'units'     => __( 'Units', 'blueworx-hiraste-enhancements' ),
				],
				'default' => 'reviews',
			]
		);

		$this->add_control(
			'reviews_template_slug',
			[
				'label'     => __( 'Review Template Slug', 'blueworx-hiraste-enhancements' ),
				'type'      => Controls_Manager::TEXT,
				'default'   => 'hiraste-review-block-loop-item',
				'condition' => [ 'related_type' => 'reviews' ],
			]
		);

		$this->add_control(
			'units_template_slug',
			[
				'label'     => __( 'Unit Template Slug', 'blueworx-hiraste-enhancements' ),
				'type'      => Controls_Manager::TEXT,
				'default'   => 'hiraste-single-property-units-loop-item',
				'condition' => [ 'related_type' => 'units' ],
			]
		);

		$this->add_control(
			'layout_type',
			[
				'label'   => __( 'Layout Type', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::SELECT,
				'options' => [
					'grid'     => __( 'Grid', 'blueworx-hiraste-enhancements' ),
					'carousel' => __( 'Carousel', 'blueworx-hiraste-enhancements' ),
				],
				'default' => 'grid',
			]
		);

		$this->add_control(
			'columns_desktop',
			[
				'label'   => __( 'Desktop Columns', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::SELECT,
				'options' => [
					'1' => __( '1 Column', 'blueworx-hiraste-enhancements' ),
					'2' => __( '2 Columns', 'blueworx-hiraste-enhancements' ),
					'3' => __( '3 Columns', 'blueworx-hiraste-enhancements' ),
					'4' => __( '4 Columns', 'blueworx-hiraste-enhancements' ),
				],
				'default' => '3',
			]
		);

		$this->add_control(
			'columns_tablet',
			[
				'label'   => __( 'Tablet Columns', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::SELECT,
				'options' => [
					'1' => __( '1 Column', 'blueworx-hiraste-enhancements' ),
					'2' => __( '2 Columns', 'blueworx-hiraste-enhancements' ),
					'3' => __( '3 Columns', 'blueworx-hiraste-enhancements' ),
					'4' => __( '4 Columns', 'blueworx-hiraste-enhancements' ),
				],
				'default' => '2',
			]
		);

		$this->add_control(
			'columns_mobile',
			[
				'label'   => __( 'Mobile Columns', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::SELECT,
				'options' => [
					'1' => __( '1 Column', 'blueworx-hiraste-enhancements' ),
					'2' => __( '2 Columns', 'blueworx-hiraste-enhancements' ),
					'3' => __( '3 Columns', 'blueworx-hiraste-enhancements' ),
					'4' => __( '4 Columns', 'blueworx-hiraste-enhancements' ),
				],
				'default' => '1',
			]
		);

		$this->add_control(
			'column_gap',
			[
				'label'   => __( 'Column Spacing', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::NUMBER,
				'min'     => 0,
				'max'     => 200,
				'step'    => 1,
				'default' => 40,
			]
		);

		$this->add_control(
			'row_gap',
			[
				'label'   => __( 'Row Spacing', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::NUMBER,
				'min'     => 0,
				'max'     => 200,
				'step'    => 1,
				'default' => 40,
			]
		);

		$this->add_control(
			'show_arrows',
			[
				'label'        => __( 'Show Arrows', 'blueworx-hiraste-enhancements' ),
				'type'         => Controls_Manager::SWITCHER,
				'label_on'     => __( 'Show', 'blueworx-hiraste-enhancements' ),
				'label_off'    => __( 'Hide', 'blueworx-hiraste-enhancements' ),
				'return_value' => 'yes',
				'default'      => 'yes',
				'condition'    => [ 'layout_type' => 'carousel' ],
			]
		);

		$this->add_control(
			'show_dots',
			[
				'label'        => __( 'Show Dots', 'blueworx-hiraste-enhancements' ),
				'type'         => Controls_Manager::SWITCHER,
				'label_on'     => __( 'Show', 'blueworx-hiraste-enhancements' ),
				'label_off'    => __( 'Hide', 'blueworx-hiraste-enhancements' ),
				'return_value' => 'yes',
				'default'      => 'yes',
				'condition'    => [ 'layout_type' => 'carousel' ],
			]
		);

		$this->add_control(
			'no_results_message',
			[
				'label'   => __( 'Empty Message', 'blueworx-hiraste-enhancements' ),
				'type'    => Controls_Manager::TEXT,
				'default' => __( 'No related items found.', 'blueworx-hiraste-enhancements' ),
			]
		);

		$this->end_controls_section();
	}

	protected function render() {
		$settings = $this->get_settings_for_display();
		$property_id = $this->get_current_property_id();
		$related_type = $this->sanitize_related_type( $settings['related_type'] ?? 'reviews' );
		$template_slug = '';
		$template_id = 0;
		$layout_type = $this->sanitize_layout_type( $settings['layout_type'] ?? 'grid' );
		$columns_desktop = $this->sanitize_columns( $settings['columns_desktop'] ?? $settings['columns'] ?? '3', 3 );
		$columns_tablet = $this->sanitize_columns( $settings['columns_tablet'] ?? '2', 2 );
		$columns_mobile = $this->sanitize_columns( $settings['columns_mobile'] ?? '1', 1 );
		$column_gap = $this->sanitize_pixel_value( $settings['column_gap'] ?? 40, 40 );
		$row_gap = $this->sanitize_pixel_value( $settings['row_gap'] ?? 40, 40 );
		$show_arrows = ( $settings['show_arrows'] ?? 'yes' ) === 'yes';
		$show_dots = ( $settings['show_dots'] ?? 'yes' ) === 'yes';
		$no_results_message = trim( (string) ( $settings['no_results_message'] ?? '' ) );

		$template_slug = $this->get_template_slug_for_type( $related_type, $settings );
		$template_id = $this->get_template_id_by_slug( $template_slug );

		// This widget sits inside the template it shows: print nothing instead of a grid inside every card.
		if ( $template_id && sl_esf_template_is_rendering( $template_id ) ) {
			return;
		}

		if ( $no_results_message === '' ) {
			$no_results_message = __( 'No related items found.', 'blueworx-hiraste-enhancements' );
		}

		$this->render_open_wrapper( $columns_desktop, $columns_tablet, $columns_mobile, $column_gap, $row_gap, $layout_type );

		if ( ! $property_id ) {
			$this->render_notice( __( 'No property found for this widget.', 'blueworx-hiraste-enhancements' ) );
			echo '</div>';
			return;
		}

		if ( ! $template_id ) {
			$this->render_notice(
				sprintf(
					/* translators: %s is an Elementor template slug. */
					__( 'Template not found: %s', 'blueworx-hiraste-enhancements' ),
					$template_slug
				)
			);
			echo '</div>';
			return;
		}

		$this->render_posts( $property_id, $related_type, $template_id, $no_results_message, $layout_type, $columns_desktop, $columns_tablet, $columns_mobile, $show_arrows, $show_dots );

		echo '</div>';
	}

	private function render_posts( $property_id, $related_type, $template_id, $no_results_message, $layout_type, $columns_desktop, $columns_tablet, $columns_mobile, $show_arrows, $show_dots ) {
		global $post;

		$field_name = $related_type === 'units' ? 'select_units' : 'select_reviews';
		$post_type = $related_type === 'units' ? 'unit' : 'review';
		$post_ids = $this->normalize_post_ids( sl_esf_field( $field_name, $property_id ) );

		if ( empty( $post_ids ) ) {
			$this->render_notice( $no_results_message );
			return;
		}

		$posts = get_posts([
			'post_type'      => $post_type,
			'post_status'    => 'publish',
			'post__in'       => $post_ids,
			'orderby'        => 'post__in',
			'posts_per_page' => -1,
		]);

		if ( empty( $posts ) ) {
			$this->render_notice( $no_results_message );
			return;
		}

		$old_post = $post instanceof WP_Post ? $post : null;

		if ( 'carousel' === $layout_type ) {
			$slides = [];
			foreach ( $posts as $related_post ) {
				$post = $related_post;
				setup_postdata( $post );
				$slides[] = $this->render_loop_item_template( $template_id );
			}
			echo SL_ESF_Property_Sections::carousel( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Elementor returns rendered template HTML.
				$slides,
				[
					'columns'     => [ $columns_desktop, $columns_tablet, $columns_mobile ],
					'loop'        => 'units' === $related_type,
					'arrows'      => (bool) $show_arrows,
					'dots'        => (bool) $show_dots,
					'slide_tag'   => 'article',
					'slide_class' => 'sl-esf-results__item',
					'elementor'   => true,
				]
			);
		} else {
			echo '<div class="sl-esf-results__grid">';
			foreach ( $posts as $related_post ) {
				$post = $related_post;
				setup_postdata( $post );
				echo '<article class="sl-esf-results__item">';
				echo $this->render_loop_item_template( $template_id ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Elementor returns rendered template HTML.
				echo '</article>';
			}
			echo '</div>';
		}

		wp_reset_postdata();
		if ( $old_post instanceof WP_Post ) {
			$post = $old_post;
			setup_postdata( $post );
		}
	}

	private function normalize_post_ids( $value ) {
		$ids = [];

		if ( empty( $value ) ) {
			return $ids;
		}

		if ( is_string( $value ) ) {
			$value = maybe_unserialize( $value );
		}

		if ( is_numeric( $value ) ) {
			return [ absint( $value ) ];
		}

		if ( $value instanceof WP_Post ) {
			return [ absint( $value->ID ) ];
		}

		if ( is_object( $value ) && isset( $value->ID ) ) {
			return [ absint( $value->ID ) ];
		}

		if ( ! is_array( $value ) ) {
			return $ids;
		}

		foreach ( $value as $item ) {
			if ( is_numeric( $item ) ) {
				$ids[] = absint( $item );
				continue;
			}

			if ( $item instanceof WP_Post ) {
				$ids[] = absint( $item->ID );
				continue;
			}

			if ( is_object( $item ) && isset( $item->ID ) ) {
				$ids[] = absint( $item->ID );
				continue;
			}

			if ( is_array( $item ) && isset( $item['ID'] ) ) {
				$ids[] = absint( $item['ID'] );
			}
		}

		return array_values( array_unique( array_filter( $ids ) ) );
	}

	private function get_current_property_id() {
		$queried_id = absint( get_queried_object_id() );
		if ( $queried_id && get_post_type( $queried_id ) === 'property' ) {
			return $queried_id;
		}

		$current_id = absint( get_the_ID() );
		if ( $current_id && get_post_type( $current_id ) === 'property' ) {
			return $current_id;
		}

		return 0;
	}

	private function get_template_slug_for_type( $related_type, $settings ) {
		$defaults = [
			'reviews'   => 'hiraste-review-block-loop-item',
			'units'     => 'hiraste-single-property-units-loop-item',
		];
		$setting_key = $related_type . '_template_slug';
		$slug = sanitize_title( $settings[ $setting_key ] ?? $defaults[ $related_type ] );

		return $slug !== '' ? $slug : $defaults[ $related_type ];
	}

	private function get_template_id_by_slug( $slug ) {
		return sl_esf_get_template_id_by_slug( $slug );
	}

	private function render_loop_item_template( $template_id ) {
		$with_css = empty( $this->rendered_template_css[ $template_id ] );
		$this->rendered_template_css[ $template_id ] = true;

		return sl_esf_render_elementor_template( $template_id, $with_css );
	}

	private function render_open_wrapper( $columns_desktop, $columns_tablet, $columns_mobile, $column_gap, $row_gap, $layout_type ) {
		printf(
			'<div class="sl-esf-results sl-esf-results--columns-%1$d sl-esf-results--%6$s" style="--sl-esf-results-columns-desktop:%1$d;--sl-esf-results-columns-tablet:%2$d;--sl-esf-results-columns-mobile:%3$d;--sl-esf-results-column-gap:%4$dpx;--sl-esf-results-row-gap:%5$dpx;">',
			absint( $columns_desktop ),
			absint( $columns_tablet ),
			absint( $columns_mobile ),
			absint( $column_gap ),
			absint( $row_gap ),
			esc_attr( $layout_type )
		);
	}

	private function render_notice( $message ) {
		printf(
			'<div class="sl-esf-results__notice">%s</div>',
			esc_html( $message )
		);
	}

	private function sanitize_related_type( $related_type ) {
		$related_type = (string) $related_type;
		return in_array( $related_type, [ 'reviews', 'units' ], true ) ? $related_type : 'reviews';
	}

	private function sanitize_layout_type( $layout_type ) {
		$layout_type = (string) $layout_type;
		return in_array( $layout_type, [ 'grid', 'carousel' ], true ) ? $layout_type : 'grid';
	}

	private function sanitize_columns( $columns, $default = 3 ) {
		$columns = (string) $columns;
		return in_array( $columns, [ '1', '2', '3', '4' ], true ) ? absint( $columns ) : $default;
	}

	private function sanitize_pixel_value( $value, $default ) {
		if ( $value === '' || ! is_numeric( $value ) ) {
			return $default;
		}

		return max( 0, min( absint( $value ), 200 ) );
	}
}
