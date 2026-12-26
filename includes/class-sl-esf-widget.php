<?php
if ( ! defined( 'ABSPATH' ) ) exit;

require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-search-form.php';

use Elementor\Widget_Base;
use Elementor\Controls_Manager;

class SL_ESF_Widget extends Widget_Base {

	public function get_name() { return 'sl_esf_search_form'; }
	public function get_title() { return __( 'Search Form', 'blueworx-hiraste-enhancements' ); }
	public function get_icon() { return 'eicon-search'; }
	public function get_categories() { return [ 'general' ]; }
	public function get_script_depends() { return [ 'sl-esf-frontend' ]; }
	public function get_style_depends() { return [ 'sl-esf-frontend' ]; }

	protected function register_controls() {
		$this->start_controls_section(
			'section_content',
			[ 'label' => __( 'Content', 'blueworx-hiraste-enhancements' ), 'tab' => Controls_Manager::TAB_CONTENT ]
		);

		$this->add_control(
			'placeholder_destination',
			[ 'label' => __( 'Destination Placeholder', 'blueworx-hiraste-enhancements' ), 'type' => Controls_Manager::TEXT,
			  'default' => __( 'Where would you like to go?', 'blueworx-hiraste-enhancements' ) ]
		);

		$this->add_control(
			'search_button_label',
			[ 'label' => __( 'Button Label', 'blueworx-hiraste-enhancements' ), 'type' => Controls_Manager::TEXT,
			  'default' => __( 'SEARCH', 'blueworx-hiraste-enhancements' ) ]
		);

		$this->add_control(
			'max_units',
			[ 'label' => __( 'Max Units', 'blueworx-hiraste-enhancements' ), 'type' => Controls_Manager::NUMBER,
			  'min' => 1, 'max' => 20, 'step' => 1, 'default' => 10 ]
		);

		$this->add_control(
			'default_units',
			[ 'label' => __( 'Default Units', 'blueworx-hiraste-enhancements' ), 'type' => Controls_Manager::NUMBER,
			  'min' => 0, 'max' => 10, 'step' => 1, 'default' => 0 ]
		);

		$this->add_control(
			'default_guests',
			[ 'label' => __( 'Default Guests', 'blueworx-hiraste-enhancements' ), 'type' => Controls_Manager::NUMBER,
			  'min' => 0, 'max' => 50, 'step' => 1, 'default' => 0 ]
		);

		$this->add_control(
			'advanced_label',
			[ 'label' => __( 'Advanced Toggle Label', 'blueworx-hiraste-enhancements' ), 'type' => Controls_Manager::TEXT,
			  'default' => __( 'Advanced Search', 'blueworx-hiraste-enhancements' ) ]
		);

		$this->add_control(
			'form_action',
			[ 'label' => __( 'Form Action', 'blueworx-hiraste-enhancements' ), 'type' => Controls_Manager::TEXT,
			  'description' => __( 'Typically leave as "/" to use WordPress search results.', 'blueworx-hiraste-enhancements' ),
			  'default' => '/' ]
		);

		$this->end_controls_section();
	}

	protected function render() {
		$settings = $this->get_settings_for_display();
		$settings['uid'] = 'sl-esf-' . $this->get_id();

		echo SL_ESF_Search_Form::render( $settings ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
	}
}
