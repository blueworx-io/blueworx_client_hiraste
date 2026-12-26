<?php
/**
 * Plugin Name: BlueWorx Labs | Hiraste Travel
 * Description: Hiraste Travel enhancements: property, unit and review types, search and filtered results, property pages, related items, and property favourites.
 * Version: 0.21.0
 * Author: BlueWorx Labs
 * License: GPLv2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Requires at least: 6.2
 * Requires PHP: 7.4
 * Text Domain: blueworx-hiraste-enhancements
 */

if ( ! defined( 'ABSPATH' ) ) exit;

define( 'SL_ESF_VERSION', '0.21.0' );
define( 'SL_ESF_PLUGIN_FILE', __FILE__ );
define( 'SL_ESF_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'SL_ESF_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

require_once SL_ESF_PLUGIN_DIR . 'plugin-update-checker/plugin-update-checker.php';

// The shared BlueWorx page lock: pages built from this plugin's section blocks cannot be
// re-laid-out by anyone but an administrator. Copied whole from the foundation; never edited here.
require_once SL_ESF_PLUGIN_DIR . 'blueworx-page-lock/blueworx-page-lock.php';

// The BlueWorx admin design system, copied whole from the foundation; never edited here.
require_once SL_ESF_PLUGIN_DIR . 'assets/blueworx-admin-design.php';

// The shared BlueWorx page editor, copied whole from the foundation; never edited here. It loads on
// plugins_loaded at priority 0, before init() below sets up the screens that use it.
require_once SL_ESF_PLUGIN_DIR . 'blueworx-page-editor/blueworx-page-editor.php';

use YahnisElsts\PluginUpdateChecker\v5\PucFactory;

// The site updates itself from this repo's GitHub Releases. The third argument
// must equal the installed folder name and the release workflow's plugin_slug;
// if they disagree, WordPress installs the update as a second copy.
$sl_esf_update_checker = PucFactory::buildUpdateChecker(
	'https://github.com/blueworx-io/blueworx_client_hiraste/',
	__FILE__,
	'blueworx_hiraste_enhancements'
);

/*
 * The repo is private, so the site needs a token to see releases. It lives in
 * wp-config.php — never in the plugin, never in the repo:
 *
 *     define( 'BLUEWORX_PLUGIN_UPDATE_TOKEN', 'github_pat_...' );
 */
if ( defined( 'BLUEWORX_PLUGIN_UPDATE_TOKEN' ) && BLUEWORX_PLUGIN_UPDATE_TOKEN ) {
	$sl_esf_update_checker->setAuthentication( BLUEWORX_PLUGIN_UPDATE_TOKEN );
}

// Install the zip attached to the Release, not GitHub's source tarball, whose
// folder name WordPress would treat as a different plugin.
$sl_esf_update_checker->getVcsApi()->enableReleaseAssets();

final class SL_ESF_Plugin {

	public function __construct() {
		add_action( 'plugins_loaded', [ $this, 'init' ] );
	}

	public function init() {
		require_once SL_ESF_PLUGIN_DIR . 'includes/sl-esf-template-helpers.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-favourites.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-property-count.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-unit-popup.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-read-more.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-unit-property-backfill.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-property-map.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-list-with-us-form.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-site-search.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-blocks.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-results-query.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-search-form.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-property-sections.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-term-grid.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-unit-dialog.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-property-templates.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-templates-settings.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-analytics-limit.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-performance.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-divider.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-content-types.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-fields.php';
		new SL_ESF_Favourites();
		new SL_ESF_Property_Count();
		new SL_ESF_Unit_Popup();
		new SL_ESF_Read_More();
		new SL_ESF_Unit_Property_Backfill();
		new SL_ESF_Property_Map();
		new SL_ESF_List_With_Us_Form();
		new SL_ESF_Site_Search();
		new SL_ESF_Blocks();
		new SL_ESF_Property_Templates();
		new SL_ESF_Templates_Settings();
		new SL_ESF_Analytics_Limit();
		new SL_ESF_Performance();
		new SL_ESF_Divider();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-dashboard.php';
		new SL_ESF_Dashboard();
		new SL_ESF_Content_Types();
		new SL_ESF_Fields();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-unit-link.php';
		new SL_ESF_Unit_Link();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-unit-review-redirect.php';
		new SL_ESF_Unit_Review_Redirect();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-old-addresses.php';
		new SL_ESF_Old_Addresses();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-fonts.php';
		new SL_ESF_Fonts();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-pages-style.php';
		new SL_ESF_Pages_Style();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-editor-layout.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-editor-links.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-editors.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-term-user-fields.php';
		new SL_ESF_Editors();
		new SL_ESF_Term_User_Fields();
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-blog.php';
		new SL_ESF_Blog();

		// The search form's script and style are registered here as well as on Elementor's hook, so the block works without Elementor.
		add_action( 'init', [ $this, 'register_assets' ] );
		add_action( 'elementor/widgets/register', [ $this, 'register_widget' ] );
		add_action( 'elementor/frontend/after_register_scripts', [ $this, 'register_assets' ] );
		add_action( 'elementor/frontend/widget/before_render', [ $this, 'start_loop_grid_term_filtering' ] );
		add_action( 'elementor/frontend/widget/after_render', [ $this, 'stop_loop_grid_term_filtering' ] );
		add_action( 'admin_menu', [ $this, 'register_admin_page' ] );
		add_action( 'admin_init', [ $this, 'ensure_property_admin_caps' ] );
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueue_term_order_admin_assets' ] );
		add_action( 'admin_notices', [ $this, 'render_term_order_notice' ] );
		add_action( 'wp_ajax_sl_esf_save_term_order', [ $this, 'save_term_order' ] );
		add_filter( 'user_has_cap', [ $this, 'grant_property_caps_to_administrators' ], 10, 4 );
		add_filter( 'terms_clauses', [ $this, 'order_supported_taxonomy_terms' ], 10, 3 );
	}

	public function ensure_property_admin_caps() {
		$role = get_role( 'administrator' );
		if ( ! $role ) {
			return;
		}

		foreach ( $this->get_property_admin_caps() as $cap ) {
			if ( empty( $role->capabilities[ $cap ] ) ) {
				$role->add_cap( $cap );
			}
		}
	}

	public function grant_property_caps_to_administrators( $allcaps, $caps, $args, $user ) {
		if ( ! is_admin() || ! $user instanceof WP_User || ! in_array( 'administrator', (array) $user->roles, true ) ) {
			return $allcaps;
		}

		foreach ( $this->get_property_admin_caps() as $cap ) {
			$allcaps[ $cap ] = true;
		}

		return $allcaps;
	}

	private function get_property_admin_caps() {
		// Asked on every capability check, which Elementor's editor makes thousands of times.
		static $caps_cache = null;
		if ( $caps_cache !== null ) {
			return $caps_cache;
		}

		$cap_names = [
			'edit_posts',
			'edit_others_posts',
			'publish_posts',
			'read_private_posts',
			'delete_posts',
			'delete_private_posts',
			'delete_published_posts',
			'delete_others_posts',
			'edit_private_posts',
			'edit_published_posts',
			'create_posts',
		];

		$caps = [ 'read' ];
		$post_type = get_post_type_object( 'property' );

		if ( $post_type && ! empty( $post_type->cap ) ) {
			foreach ( $cap_names as $cap_name ) {
				if ( ! empty( $post_type->cap->{$cap_name} ) ) {
					$caps[] = $post_type->cap->{$cap_name};
				}
			}
		}

		$caps = array_merge( $caps, [
			'edit_properties',
			'edit_others_properties',
			'publish_properties',
			'read_private_properties',
			'delete_properties',
			'delete_private_properties',
			'delete_published_properties',
			'delete_others_properties',
			'edit_private_properties',
			'edit_published_properties',
			'create_properties',
		] );

		$caps = array_values( array_unique( array_filter( array_map( 'sanitize_key', $caps ) ) ) );

		// Only remember the list once the property post type exists, so an early call cannot freeze a short one.
		if ( $post_type ) {
			$caps_cache = $caps;
		}

		return $caps;
	}

	public function enqueue_term_order_admin_assets( $hook_suffix ) {
		if ( $hook_suffix !== 'edit-tags.php' ) {
			return;
		}

		$screen = get_current_screen();
		if ( ! $screen || empty( $screen->taxonomy ) || ! $this->is_orderable_taxonomy( $screen->taxonomy ) ) {
			return;
		}

		wp_enqueue_script( 'jquery-ui-sortable' );
		wp_register_script( 'sl-esf-admin-term-order', '', [ 'jquery', 'jquery-ui-sortable' ], SL_ESF_VERSION, true );
		wp_enqueue_script( 'sl-esf-admin-term-order' );
		wp_add_inline_script(
			'sl-esf-admin-term-order',
			sprintf(
				'jQuery(function($){var table=$(".wp-list-table.tags tbody");if(!table.length){return;}table.sortable({items:"tr[id^=\'tag-\']",axis:"y",cursor:"move",helper:function(e,row){row.children().each(function(){$(this).width($(this).width());});return row;},update:function(){var ids=table.children("tr[id^=\'tag-\']").map(function(){return this.id.replace("tag-","");}).get();$.post(ajaxurl,{action:"sl_esf_save_term_order",taxonomy:%s,term_ids:ids,_ajax_nonce:%s});}});table.find("tr[id^=\'tag-\']").css("cursor","move");});',
				wp_json_encode( $screen->taxonomy ),
				wp_json_encode( wp_create_nonce( 'sl_esf_save_term_order_' . $screen->taxonomy ) )
			)
		);
		wp_add_inline_style( 'common', '.wp-list-table.tags tbody tr[id^="tag-"]{cursor:move}.wp-list-table.tags tbody tr.ui-sortable-helper{background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.15)}' );
	}

	public function render_term_order_notice() {
		$screen = get_current_screen();
		if ( ! $screen || empty( $screen->taxonomy ) || ! $this->is_orderable_taxonomy( $screen->taxonomy ) ) {
			return;
		}

		echo '<div class="notice notice-info"><p>' . esc_html__( 'Drag rows to reorder these terms. Changes save automatically.', 'blueworx-hiraste-enhancements' ) . '</p></div>';
	}

	public function save_term_order() {
		$taxonomy = isset( $_POST['taxonomy'] ) ? sanitize_key( wp_unslash( $_POST['taxonomy'] ) ) : '';
		if ( ! $this->is_orderable_taxonomy( $taxonomy ) ) {
			wp_send_json_error();
		}

		check_ajax_referer( 'sl_esf_save_term_order_' . $taxonomy );

		$taxonomy_object = get_taxonomy( $taxonomy );
		$manage_cap = $taxonomy_object && ! empty( $taxonomy_object->cap->manage_terms ) ? $taxonomy_object->cap->manage_terms : 'manage_categories';
		if ( ! current_user_can( $manage_cap ) ) {
			wp_send_json_error();
		}

		$term_ids = isset( $_POST['term_ids'] ) ? array_map( 'absint', (array) wp_unslash( $_POST['term_ids'] ) ) : [];
		foreach ( $term_ids as $index => $term_id ) {
			if ( $term_id ) {
				update_term_meta( $term_id, 'sl_esf_term_order', $index + 1 );
			}
		}

		wp_send_json_success();
	}

	public function order_supported_taxonomy_terms( $clauses, $taxonomies, $args ) {
		global $wpdb;

		if ( ! empty( $args['orderby'] ) && ! in_array( $args['orderby'], [ 'name', 'term_order' ], true ) ) {
			return $clauses;
		}

		$taxonomies = array_map( 'sanitize_key', (array) $taxonomies );
		if ( empty( array_intersect( $this->get_orderable_taxonomies(), $taxonomies ) ) ) {
			return $clauses;
		}

		if ( strpos( $clauses['join'], 'sl_esf_order_meta' ) === false ) {
			$clauses['join'] .= " LEFT JOIN {$wpdb->termmeta} AS sl_esf_order_meta ON t.term_id = sl_esf_order_meta.term_id AND sl_esf_order_meta.meta_key = 'sl_esf_term_order'";
		}

		$clauses['orderby'] = 'ORDER BY CAST(COALESCE(sl_esf_order_meta.meta_value, 999999) AS UNSIGNED), t.name';
		$clauses['order'] = 'ASC';

		return $clauses;
	}

	private function get_orderable_taxonomies() {
		return [ 'destinations', 'collections', 'amenities' ];
	}

	private function is_orderable_taxonomy( $taxonomy ) {
		return in_array( sanitize_key( $taxonomy ), $this->get_orderable_taxonomies(), true );
	}

	public function start_loop_grid_term_filtering( $widget ) {
		if ( $widget && method_exists( $widget, 'get_name' ) && $widget->get_name() === 'loop-grid' ) {
			$GLOBALS['sl_esf_filter_empty_loop_grid_terms'] = true;
		}
	}

	public function stop_loop_grid_term_filtering( $widget ) {
		if ( $widget && method_exists( $widget, 'get_name' ) && $widget->get_name() === 'loop-grid' ) {
			$GLOBALS['sl_esf_filter_empty_loop_grid_terms'] = false;
		}
	}

	public function register_assets() {
		wp_register_script(
			'sl-esf-frontend',
			SL_ESF_PLUGIN_URL . 'assets/sl-esf.js',
			[],
			SL_ESF_VERSION,
			true
		);
		wp_register_style(
			'sl-esf-frontend',
			SL_ESF_PLUGIN_URL . 'assets/sl-esf.css',
			[],
			SL_ESF_VERSION
		);
	}

	public function register_widget( $widgets_manager ) {
		if ( ! did_action( 'elementor/loaded' ) ) return;

		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-widget.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-results-widget.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-related-widget.php';
		require_once SL_ESF_PLUGIN_DIR . 'includes/class-sl-esf-amenities-widget.php';

		$widgets_manager->register( new \SL_ESF_Widget() );
		$widgets_manager->register( new \SL_ESF_Results_Widget() );
		$widgets_manager->register( new \SL_ESF_Related_Widget() );
		$widgets_manager->register( new \SL_ESF_Amenities_Widget() );
	}

	public function register_admin_page() {
		add_options_page(
			__( 'Active Enhancements', 'blueworx-hiraste-enhancements' ),
			__( 'Active Enhancements', 'blueworx-hiraste-enhancements' ),
			'manage_options',
			'sl-esf-active-enhancements',
			[ $this, 'render_admin_page' ]
		);
	}

	public function render_admin_page() {
		$features = [
			[
				'title' => __( 'Elementor Property Search Form', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds an Elementor widget for property search with a where box (suggesting destinations and properties), guests, units, and advanced filters.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Destination, Collection, and Amenity Filters', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Connects selected destinations, collections, and amenities to WordPress property search results.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Guest Capacity Filtering', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Filters properties by the total guest capacity of their assigned units.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Multi-Unit Search Matching', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Checks each selected unit requirement against assigned property units before WordPress paginates results.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Search Asset Loading', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Loads the frontend JavaScript and CSS needed by the Elementor search form.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Enhanced Property Results Widget', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds an Elementor widget that renders filtered property results using a selected Elementor Loop Item template, shuffled on every visit.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Site-wide Simple Search', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Shows a plain search box at the top of every page. It searches property and destination names and gives the same results as the Where box in Advanced Search. Add [hiraste_simple_search] to put it somewhere else; to switch off the automatic box, use the sl_esf_show_site_search filter.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Property Related Items Widget', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds an Elementor widget for showing selected reviews or selected units on property pages in a grid or carousel.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Property Amenities Widget', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds an Elementor widget for showing assigned property amenities with icons in a loop grid.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Faster Page Loading', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Block styles load only for the blocks on the page (SureCart pages keep theirs), Google Fonts load as one request with only the weights used, the icon font shows a fallback while it loads, and the homepage hero image loads first and is never lazy-loaded. Each can be switched off with a filter: sl_esf_load_block_styles_on_demand, sl_esf_trim_google_fonts, sl_esf_icon_font_display_swap, sl_esf_preload_hero_image.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Taxonomy Ordering', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds drag-and-drop ordering for destinations, collections, and amenities in WordPress admin.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Property Favourites', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds the [favourite_button] shortcode so logged-in users can save properties to the ACF "favourites" field on their user profile.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Property Count', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds the [tax_post_count] shortcode showing how many properties match on search results and archives.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Unit Popup', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Adds the [unit_popup_container] shortcode and loads the clicked unit\'s Elementor template into the unit popup.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Read More Toggle', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Trims any block with the read_more_text CSS class to 400 characters with a Read more link.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Unit Property Fill-In', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Runs once to fill each unit\'s Property field from the units already listed on its property.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Property Map', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Shows an ad-free OpenStreetMap of each property, located from its Google Maps link. Opens under search results from "View on map"; add [property_map] to the property page.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Built-in Property Templates', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'Search results, property listings and related properties built in code, with no Elementor template. Switch each on in Settings > Property templates. Also available as the Property results and Related properties blocks and the [hiraste_property_results] and [hiraste_related_properties] shortcodes.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'List With Us Page Layout', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'A locked whole-page layout with the enquiry form (SureForms). Start a new page with ?hiraste_layout=list-with-us on the Add New page address. Words, images and links can be changed; the sections cannot be moved, added or removed. Enquiries are emailed to hello@hiraste.com and kept in SureForms Entries.', 'blueworx-hiraste-enhancements' ),
			],
			[
				'title' => __( 'Social Responsibility Page Layout', 'blueworx-hiraste-enhancements' ),
				'body'  => __( 'A locked whole-page layout (five section blocks). Start a new page with ?hiraste_layout=social-responsibility on the Add New page address. Words, images and links can be changed; the sections cannot be moved, added or removed. Only pages made from this layout are locked; other pages are not affected.', 'blueworx-hiraste-enhancements' ),
			],
		];
		?>
		<div class="wrap">
			<h1><?php echo esc_html__( 'Active Enhancements', 'blueworx-hiraste-enhancements' ); ?></h1>
			<p><?php echo esc_html__( 'These features are currently active in this plugin.', 'blueworx-hiraste-enhancements' ); ?></p>
			<div style="display:grid;gap:16px;max-width:1200px;">
				<?php foreach ( $features as $feature ) : ?>
					<div style="width:100%;background:#fff;border:1px solid #dcdcde;border-left:4px solid #2271b1;padding:18px 20px;box-sizing:border-box;">
						<h2 style="margin:0 0 8px;font-size:18px;"><?php echo esc_html( $feature['title'] ); ?></h2>
						<p style="margin:0;font-size:14px;"><?php echo esc_html( $feature['body'] ); ?></p>
					</div>
				<?php endforeach; ?>
			</div>
		</div>
		<?php
	}
}

new SL_ESF_Plugin();

add_filter( 'get_terms_args', function( $args, $taxonomies ) {
	if ( is_admin() || empty( $GLOBALS['sl_esf_filter_empty_loop_grid_terms'] ) ) {
		return $args;
	}

	$supported_taxonomies = [ 'destinations', 'collections' ];
	$taxonomies = array_map( 'sanitize_key', (array) $taxonomies );

	if ( empty( array_intersect( $supported_taxonomies, $taxonomies ) ) ) {
		return $args;
	}

	$args['hide_empty'] = true;
	return $args;
}, 10, 2 );


// ---- Search integration (properties + units filtering) ----

function blueworx_hiraste_enhancements_clean_int_array( $value ) {
	if ( ! is_array( $value ) ) {
		$value = [ $value ];
	}

	return array_values( array_filter( array_map( 'absint', $value ) ) );
}

/**
 * The Cache-Control value for a page that must not be stored: "no-store" is what CDNs and server
 * caches obey, and WordPress 6.2 to 6.7 leave it out of nocache_headers() for some visitors.
 */
const SL_ESF_NO_STORE = 'no-cache, must-revalidate, max-age=0, no-store, private';

/**
 * Whether this page has been marked as not to be cached. Set by sl_esf_keep_page_out_of_cache().
 */
function sl_esf_page_is_kept_out_of_cache( $set = false ) {
	static $kept = false;
	if ( $set ) {
		$kept = true;
	}
	return $kept;
}

// Anything that sends WordPress's own no-cache headers afterwards (the property map does when a map is
// still pending) must not take no-store away from a page marked here.
add_filter( 'nocache_headers', function( $headers ) {
	if ( sl_esf_page_is_kept_out_of_cache() ) {
		$headers['Cache-Control'] = SL_ESF_NO_STORE;
	}
	return $headers;
}, 99 );

/**
 * Asks page caches not to keep the page being built: plugin caches through
 * DONOTCACHEPAGE, and CDNs or server caches through no-store headers. The page
 * is held in an output buffer until it is built (see SL_ESF_Property_Map), so
 * the headers can still be sent from inside the results widget.
 */
function sl_esf_keep_page_out_of_cache() {
	sl_esf_page_is_kept_out_of_cache( true );

	if ( ! defined( 'DONOTCACHEPAGE' ) ) {
		define( 'DONOTCACHEPAGE', true );
	}
	if ( ! headers_sent() ) {
		nocache_headers();
		header( 'Cache-Control: ' . SL_ESF_NO_STORE );
	}
}

/**
 * Whether the shuffle seed was made up for this visit rather than asked for in the address.
 */
function sl_esf_shuffle_seed_is_random() {
	return sl_esf_get_shuffle_seed( true );
}

/**
 * Seed for the shuffled results order. The search form adds a fresh one to each
 * search and the results pagination carries it, so pages never repeat or skip a
 * property. A visit without one (a destination page, or a search address typed
 * or bookmarked) gets a new random seed every time. The seed is picked once per
 * request. A page that shows the shuffled order calls sl_esf_shuffle_shown().
 */
function sl_esf_get_shuffle_seed( $ask_if_random = false ) {
	static $seed = null;
	static $random = false;

	if ( $seed === null ) {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public search query, sanitized before use.
		$requested = isset( $_GET['shuffle'] ) && ! is_array( $_GET['shuffle'] ) ? absint( wp_unslash( $_GET['shuffle'] ) ) : 0;

		if ( $requested >= 1 && $requested <= 999999 ) {
			$seed = $requested;
		} else {
			$seed = wp_rand( 1, 999999 );
			$random = true;
		}
	}

	return $ask_if_random ? $random : $seed;
}

/**
 * The orderby value that asks for the shuffled order. The posts_orderby filter below turns it into the
 * real ORDER BY: random, but the same for the same seed.
 */
function sl_esf_get_shuffle_orderby() {
	return 'sl_esf_shuffle';
}

// RAND(seed) repeats its numbers but can hand them to different properties when the database reads a
// different index on the next request, so page 2 could repeat or skip a property. This sorts by a value
// worked out from each property's ID and the seed, which is the same on every request.
add_filter( 'posts_orderby', function( $orderby, $q ) {
	if ( 'sl_esf_shuffle' !== $q->get( 'orderby' ) ) {
		return $orderby;
	}

	global $wpdb;
	return $wpdb->prepare( "MD5(CONCAT(%d, '-', {$wpdb->posts}.ID)) ASC, {$wpdb->posts}.ID ASC", sl_esf_get_shuffle_seed() ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb.
}, 10, 2 );

// Each order number is its own result list, rarely asked for twice: keep every shuffled query (the
// standard pages, the results widget, or anyone asking for the shuffle by name) out of a persistent cache.
add_action( 'pre_get_posts', function( $q ) {
	if ( sl_esf_get_shuffle_orderby() === $q->get( 'orderby' ) ) {
		$q->set( 'cache_results', false );
	}
}, 99 );

// With cache_results off WordPress also stops loading the posts' meta and terms in one go; do that here.
add_filter( 'the_posts', function( $posts, $q ) {
	if ( 'sl_esf_shuffle' === $q->get( 'orderby' ) && $posts ) {
		update_post_caches( $posts, array_values( array_unique( wp_list_pluck( $posts, 'post_type' ) ) ), true, true );
	}
	return $posts;
}, 10, 2 );

/**
 * Called when a page shows the shuffled order. If the seed was made up for this visit, a cached
 * copy would show the same order to everyone until the cache cleared, so the page is kept out of caches.
 */
function sl_esf_shuffle_shown() {
	if ( sl_esf_shuffle_seed_is_random() ) {
		sl_esf_keep_page_out_of_cache();
	}
}

/**
 * Whether the page's own (main) query was shuffled. Set by the hook below.
 */
function sl_esf_main_query_is_shuffled( $set = false ) {
	static $shuffled = false;
	if ( $set ) {
		$shuffled = true;
	}
	return $shuffled;
}

// Search results and destination, collection and amenity pages shuffle too, for themes that list the
// page's own query (the standard WordPress templates). The Elementor results widget runs its own query.
// A page asked to sort (orderby in the address) and feeds keep their order. This is decided before any
// template runs, so every page link carries the order number and the headers can still be sent. A site
// whose pages only show Elementor's own lists (Newest First) can switch it off, and keep those pages
// cacheable, with add_filter( 'sl_esf_shuffle_main_query', '__return_false' ).
add_action( 'pre_get_posts', function( $q ) {
	if ( is_admin() || ! $q->is_main_query() ) return;

	// Asking for the shuffle by its own name in the address (?orderby=sl_esf_shuffle) is the same as no
	// order at all, on every page and feed: only this hook puts the shuffle on a page's own list, where
	// it also keeps the page out of caches.
	if ( sl_esf_get_shuffle_orderby() === $q->get( 'orderby' ) ) {
		$q->set( 'orderby', '' );
	}

	if ( $q->is_feed() ) return;
	if ( ! $q->is_search() && ! $q->is_tax( [ 'destinations', 'collections', 'amenities' ] ) ) return;

	// orderby can be a word or, for several sort fields, a list.
	$orderby = $q->get( 'orderby' );
	if ( ! empty( $orderby ) ) return;
	// A sort link that sets only the direction (?order=asc) is a sort request too.
	$order = $q->get( 'order' );
	if ( is_array( $order ) || in_array( strtoupper( (string) $order ), [ 'ASC', 'DESC' ], true ) ) return;
	if ( ! apply_filters( 'sl_esf_shuffle_main_query', true, $q ) ) return;

	$q->set( 'orderby', sl_esf_get_shuffle_orderby() );
	sl_esf_main_query_is_shuffled( true );
	sl_esf_shuffle_shown();
}, 30 );

// Page links from the standard templates carry the order number, so page 2 carries on from page 1.
add_filter( 'get_pagenum_link', function( $link ) {
	if ( ! sl_esf_main_query_is_shuffled() ) {
		return $link;
	}

	// get_pagenum_link() returns an escaped address unless asked not to; keep it as it came.
	$escaped = strpos( $link, '&#038;' ) !== false;
	$url = add_query_arg( 'shuffle', sl_esf_get_shuffle_seed(), str_replace( '&#038;', '&', $link ) );

	return $escaped ? str_replace( '&', '&#038;', $url ) : $url;
} );

function blueworx_hiraste_enhancements_get_search_request() {
	$data = [
		'destinations'     => [],
		'collections'      => [],
		'amenities'        => [],
		'destination_term' => 0,
		'unit_boxes'       => '',
		'units'            => 0,
		'guests'           => 0,
	];

	// phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Public search form; values are sanitized below.
	$destinations = isset( $_GET['destinations'] ) ? wp_unslash( $_GET['destinations'] ) : [];
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Public search form; values are sanitized below.
	$collections = isset( $_GET['collections'] ) ? wp_unslash( $_GET['collections'] ) : [];
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Public search form; values are sanitized below.
	$amenities = isset( $_GET['amenities'] ) ? wp_unslash( $_GET['amenities'] ) : [];
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Public search form; value is sanitized below.
	$destination_term = isset( $_GET['destination_term'] ) ? wp_unslash( $_GET['destination_term'] ) : 0;
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Public search form; value is sanitized below.
	$unit_boxes = isset( $_GET['unit_boxes'] ) ? wp_unslash( $_GET['unit_boxes'] ) : '';
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Public search form; value is sanitized below.
	$units = isset( $_GET['units'] ) ? wp_unslash( $_GET['units'] ) : 0;
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Public search form; value is sanitized below.
	$guests = isset( $_GET['guests'] ) ? wp_unslash( $_GET['guests'] ) : 0;

	$data['destinations'] = blueworx_hiraste_enhancements_clean_int_array( $destinations );
	$data['collections'] = blueworx_hiraste_enhancements_clean_int_array( $collections );
	$data['amenities'] = blueworx_hiraste_enhancements_clean_int_array( $amenities );
	$data['destination_term'] = is_array( $destination_term ) ? 0 : absint( $destination_term );
	$data['unit_boxes'] = is_array( $unit_boxes ) ? '' : sanitize_text_field( $unit_boxes );
	$data['units'] = is_array( $units ) ? 0 : absint( $units );
	$data['guests'] = is_array( $guests ) ? 0 : absint( $guests );

	return $data;
}

/**
 * Text typed into the search form's "Where" box.
 */
function sl_esf_get_search_text() {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Public search query, sanitized before use.
	$text = isset( $_GET['s'] ) && ! is_array( $_GET['s'] ) ? trim( sanitize_text_field( wp_unslash( $_GET['s'] ) ) ) : '';

	// A pretty search address (/search/London/) has no ?s=; use the search WordPress worked out.
	if ( $text === '' && did_action( 'wp' ) && is_search() ) {
		$text = trim( sanitize_text_field( get_search_query( false ) ) );
	}

	return $text;
}

function sl_esf_find_matching_destination_ids( $text, $limit = 0 ) {
	$term_ids = get_terms([
		'taxonomy'   => 'destinations',
		'name__like' => $text,
		'hide_empty' => false,
		'fields'     => 'ids',
		'number'     => $limit,
	]);

	return is_wp_error( $term_ids ) ? [] : array_map( 'intval', $term_ids );
}

function sl_esf_find_name_matching_property_ids( $text, $limit = -1 ) {
	return array_map( 'intval', get_posts([
		'post_type'      => 'property',
		'post_status'    => 'publish',
		'posts_per_page' => $limit,
		'fields'         => 'ids',
		's'              => $text,
		'search_columns' => [ 'post_title' ],
		'orderby'        => 'title',
		'order'          => 'ASC',
		'no_found_rows'  => true,
	]) );
}

/**
 * Properties the typed text matches: by name, or by being in a destination whose name matches.
 */
function sl_esf_find_text_matching_property_ids( $text ) {
	$property_ids = sl_esf_find_name_matching_property_ids( $text );

	$destination_ids = sl_esf_find_matching_destination_ids( $text );
	if ( ! empty( $destination_ids ) ) {
		$property_ids = array_merge( $property_ids, get_posts([
			'post_type'      => 'property',
			'post_status'    => 'publish',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'no_found_rows'  => true,
			'tax_query'      => [[
				'taxonomy' => 'destinations',
				'field'    => 'term_id',
				'terms'    => $destination_ids,
			]],
		]) );
	}

	return array_values( array_unique( array_map( 'intval', $property_ids ) ) );
}

// Suggestions for the "Where" box: matching destinations, then matching properties.
add_action( 'rest_api_init', function() {
	register_rest_route( 'sl-esf/v1', '/suggest', [
		'methods'             => 'GET',
		'permission_callback' => '__return_true',
		'args'                => [
			'q' => [ 'type' => 'string', 'required' => true, 'sanitize_callback' => 'sanitize_text_field' ],
		],
		'callback'            => function( WP_REST_Request $request ) {
			$text = trim( (string) $request->get_param( 'q' ) );
			$suggestions = [ 'destinations' => [], 'properties' => [] ];

			if ( mb_strlen( $text ) < 3 ) {
				return rest_ensure_response( $suggestions );
			}

			foreach ( sl_esf_find_matching_destination_ids( $text, 5 ) as $term_id ) {
				$term = get_term( $term_id, 'destinations' );
				$url = get_term_link( $term_id, 'destinations' );
				if ( ! $term || is_wp_error( $term ) || is_wp_error( $url ) ) continue;

				$suggestions['destinations'][] = [
					'name' => html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' ),
					'url'  => $url,
				];
			}

			foreach ( sl_esf_find_name_matching_property_ids( $text, 8 ) as $property_id ) {
				$suggestions['properties'][] = [
					'name' => html_entity_decode( get_the_title( $property_id ), ENT_QUOTES, 'UTF-8' ),
					'url'  => get_permalink( $property_id ),
				];
			}

			return rest_ensure_response( $suggestions );
		},
	]);
} );

function sl_esf_parse_unit_requirements( $unit_boxes ) {
	$requirements = [];

	if ( ! $unit_boxes ) {
		return $requirements;
	}

	$chunks = preg_split( '/\s*\/\s*/', trim( (string) $unit_boxes ) );
	foreach ( $chunks as $chunk ) {
		$chunk = trim( $chunk );
		if ( $chunk === '' ) continue;

		$parts = array_map( 'trim', explode( ',', $chunk ) );
		if ( count( $parts ) < 2 ) continue;

		$requirements[] = [
			'sleeps' => max( 0, intval( $parts[0] ) ),
			'beds'   => max( 0, intval( $parts[1] ) ),
		];
	}

	usort( $requirements, function( $a, $b ) {
		$score_a = $a['sleeps'] + $a['beds'];
		$score_b = $b['sleeps'] + $b['beds'];
		return $score_b <=> $score_a;
	} );

	return $requirements;
}

function sl_esf_get_property_unit_ids( $property_id ) {
	$unit_ids = get_post_meta( $property_id, 'select_units', true );
	if ( empty( $unit_ids ) ) return [];

	$unit_ids = is_string( $unit_ids ) ? maybe_unserialize( $unit_ids ) : $unit_ids;
	if ( is_numeric( $unit_ids ) ) $unit_ids = [ intval( $unit_ids ) ];
	if ( ! is_array( $unit_ids ) ) return [];

	return array_values( array_filter( array_map( 'intval', $unit_ids ) ) );
}

function sl_esf_property_matches_unit_filters( $property_id, $requirements, $min_units, $guests, $unit_ids = null ) {
	if ( $unit_ids === null ) {
		$unit_ids = sl_esf_get_property_unit_ids( $property_id );
	}

	if ( $min_units && count( $unit_ids ) < $min_units ) {
		return false;
	}

	$units = [];
	$total_guests = 0;

	foreach ( $unit_ids as $unit_id ) {
		$sleeps = intval( get_post_meta( $unit_id, 'total_guests', true ) );
		$beds   = intval( get_post_meta( $unit_id, 'total_bedrooms', true ) );

		$total_guests += $sleeps;
		$units[] = [
			'id'     => $unit_id,
			'sleeps' => $sleeps,
			'beds'   => $beds,
		];
	}

	if ( $guests && $total_guests < $guests ) {
		return false;
	}

	if ( empty( $requirements ) ) {
		return true;
	}

	if ( count( $units ) < count( $requirements ) ) {
		return false;
	}

	$used = array_fill( 0, count( $units ), false );

	$match_requirement = function( $index ) use ( &$match_requirement, &$requirements, &$units, &$used ) {
		if ( $index >= count( $requirements ) ) return true;

		$requirement = $requirements[ $index ];

		for ( $i = 0; $i < count( $units ); $i++ ) {
			if ( $used[ $i ] ) continue;

			$unit = $units[ $i ];
			if ( $unit['sleeps'] < $requirement['sleeps'] ) continue;
			if ( $unit['beds'] < $requirement['beds'] ) continue;

			$used[ $i ] = true;
			if ( $match_requirement( $index + 1 ) ) return true;
			$used[ $i ] = false;
		}

		return false;
	};

	return $match_requirement( 0 );
}

function sl_esf_get_filter_cache_version() {
	return (string) get_option( 'sl_esf_filter_cache_version', '1' );
}

function sl_esf_bump_filter_cache_version() {
	update_option( 'sl_esf_filter_cache_version', (string) time(), false );
}

function blueworx_hiraste_enhancements_build_tax_query( $search_request ) {
	$grouped_terms = [
		'destinations' => [],
		'collections'  => [],
		'amenities'    => [],
	];

	foreach ( $grouped_terms as $taxonomy => $terms ) {
		if ( ! empty( $search_request[ $taxonomy ] ) ) {
			$grouped_terms[ $taxonomy ] = array_merge(
				$grouped_terms[ $taxonomy ],
				blueworx_hiraste_enhancements_clean_int_array( $search_request[ $taxonomy ] )
			);
		}
	}

	if ( ! empty( $search_request['destination_term'] ) ) {
		$grouped_terms['destinations'][] = absint( $search_request['destination_term'] );
	}

	$tax_clauses = [];
	foreach ( $grouped_terms as $taxonomy => $terms ) {
		$terms = array_values( array_unique( array_filter( array_map( 'absint', $terms ) ) ) );
		if ( empty( $terms ) ) {
			continue;
		}

		$tax_clauses[] = [
			'taxonomy' => $taxonomy,
			'field'    => 'term_id',
			'terms'    => $terms,
			'operator' => 'IN',
		];
	}

	if ( count( $tax_clauses ) < 2 ) {
		return $tax_clauses;
	}

	return array_merge( [ 'relation' => 'AND' ], $tax_clauses );
}

function sl_esf_maybe_bump_filter_cache_version_for_post( $post_id, $post = null ) {
	if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
		return;
	}

	$post_type = $post instanceof WP_Post ? $post->post_type : get_post_type( $post_id );
	if ( in_array( $post_type, [ 'property', 'unit' ], true ) ) {
		sl_esf_bump_filter_cache_version();
	}
}

add_action( 'save_post', 'sl_esf_maybe_bump_filter_cache_version_for_post', 10, 2 );
add_action( 'before_delete_post', 'sl_esf_maybe_bump_filter_cache_version_for_post', 10, 2 );
add_action( 'deleted_post', 'sl_esf_maybe_bump_filter_cache_version_for_post', 10, 2 );

function sl_esf_find_matching_property_ids( $requirements, $min_units, $guests ) {
	$cache_key = 'sl_esf_matching_' . md5( wp_json_encode([
		'requirements' => $requirements,
		'min_units'    => absint( $min_units ),
		'guests'       => absint( $guests ),
		'version'      => sl_esf_get_filter_cache_version(),
	]) );
	$cached = get_transient( $cache_key );
	if ( is_array( $cached ) ) {
		return array_map( 'intval', $cached );
	}

	$property_ids = get_posts([
		'post_type'              => 'property',
		'post_status'            => 'publish',
		'posts_per_page'         => -1,
		'fields'                 => 'ids',
		'no_found_rows'          => true,
		'update_post_meta_cache' => false,
		'update_post_term_cache' => false,
	]);

	// Read every property's meta in one query, then every unit's in one more. Reading them
	// one by one is a query per property plus two per unit, which is what made this slow.
	update_meta_cache( 'post', $property_ids );

	$min_units = absint( $min_units );
	$units_by_property = [];
	$all_unit_ids = [];
	foreach ( $property_ids as $property_id ) {
		$unit_ids = sl_esf_get_property_unit_ids( $property_id );
		$units_by_property[ $property_id ] = $unit_ids;

		// Properties with too few units are rejected without reading their units.
		if ( $min_units && count( $unit_ids ) < $min_units ) {
			continue;
		}

		foreach ( $unit_ids as $unit_id ) {
			$all_unit_ids[ $unit_id ] = true;
		}
	}
	update_meta_cache( 'post', array_keys( $all_unit_ids ) );

	$matching_ids = [];

	foreach ( $property_ids as $property_id ) {
		if ( sl_esf_property_matches_unit_filters( $property_id, $requirements, $min_units, $guests, $units_by_property[ $property_id ] ) ) {
			$matching_ids[] = intval( $property_id );
		}
	}

	set_transient( $cache_key, $matching_ids, HOUR_IN_SECONDS );

	return $matching_ids;
}

add_action( 'pre_get_posts', function( $q ) {
	if ( is_admin() || ! $q->is_main_query() ) return;
	if ( ! $q->is_search() ) return;

	// Force search to return properties.
	$q->set( 'post_type', [ 'property' ] );
	$search_request = blueworx_hiraste_enhancements_get_search_request();

	$tax_query = blueworx_hiraste_enhancements_build_tax_query( $search_request );
	if ( ! empty( $tax_query ) ) {
		$q->set( 'tax_query', $tax_query );
	}

	// Typed text matches property and destination names; these ids replace WordPress's own text search.
	$search_text = sl_esf_get_search_text();
	if ( $search_text !== '' ) {
		$text_ids = sl_esf_find_text_matching_property_ids( $search_text );
		$q->set( 'sl_esf_text_search', true );
		$q->set( 'post__in', ! empty( $text_ids ) ? $text_ids : [ 0 ] );
	}

	$raw_unit_boxes = $search_request['unit_boxes'];
	$requirements = sl_esf_parse_unit_requirements( $raw_unit_boxes );
	$min_units = $search_request['units'];
	$guests = $search_request['guests'];

	if ( empty( $requirements ) && ! $min_units && ! $guests ) {
		return;
	}

	$matching_ids = sl_esf_find_matching_property_ids( $requirements, $min_units, $guests );
	$existing_ids = $q->get( 'post__in' );

	if ( is_array( $existing_ids ) && ! empty( $existing_ids ) ) {
		$matching_ids = array_values( array_intersect( array_map( 'intval', $existing_ids ), $matching_ids ) );
	}

	$q->set( 'post__in', ! empty( $matching_ids ) ? $matching_ids : [ 0 ] );
}, 20 );

add_filter( 'posts_search', function( $search, $q ) {
	return $q->get( 'sl_esf_text_search' ) ? '' : $search;
}, 10, 2 );

// A custom results page (a search box's results address, such as /results/ or ?page_id=42) is opened with
// the search words in "s". WordPress would then look for the words in that page's own text, and answer 404
// when they are not there, before the page's results widget runs. A page asked for by name or ID with
// search words is opened as the page; its widgets still read the words from the address. Advanced Search
// also sends post_type=property, which would make WordPress look for a property of that name: dropped too.
add_filter( 'request', function( $vars ) {
	if ( ! isset( $vars['s'] ) ) {
		return $vars;
	}
	$names_page = ! empty( $vars['page_id'] ) || ( isset( $vars['pagename'] ) && '' !== $vars['pagename'] );
	if ( ! $names_page ) {
		return $vars;
	}
	// The blog's posts page is a list that WordPress searches as usual.
	$posts_page = (int) get_option( 'page_for_posts' );
	if ( $posts_page ) {
		$page = ! empty( $vars['page_id'] ) ? get_post( (int) $vars['page_id'] ) : get_page_by_path( (string) $vars['pagename'] );
		if ( $page && (int) $page->ID === $posts_page ) {
			return $vars;
		}
	}

	unset( $vars['s'] );
	if ( isset( $vars['post_type'] ) && 'property' === $vars['post_type'] ) {
		unset( $vars['post_type'] );
	}
	sl_esf_results_page_opened( true );
	return $vars;
} );

/**
 * Whether this request is a results page opened with search words (set by the request filter above).
 */
function sl_esf_results_page_opened( $set = false ) {
	static $opened = false;
	if ( $set ) {
		$opened = true;
	}
	return $opened;
}

// WordPress sends a request for the static front page by ID (?page_id=2&s=...) on to "/?s=...", which is
// the site's own search, not the results page asked for: such a request stays where it is.
add_filter( 'redirect_canonical', function( $redirect ) {
	return sl_esf_results_page_opened() ? false : $redirect;
} );

// Search engines are asked not to index a results page opened with search words, as WordPress does for
// its own search results.
add_filter( 'wp_robots', function( $robots ) {
	return sl_esf_results_page_opened() ? wp_robots_no_robots( $robots ) : $robots;
} );
