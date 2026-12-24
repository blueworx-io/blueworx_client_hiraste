<?php
/**
 * The property search results, listing, related-properties and property page templates, built in code.
 *
 * These replace four Elementor templates: the search results page, the listing (archive) loop, the
 * related-properties loop item on a property page, and the property page itself. Nothing here
 * needs Elementor: the cards, the grid and the pages are plain server-rendered HTML, and the
 * properties come from the same query the Elementor results widget uses (SL_ESF_Results_Query).
 *
 * Each can be switched on by itself (Settings > Property templates), so the live site moves over one
 * at a time and can go back at once. With a switch off, nothing here changes how a page is built.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Property_Templates {

	const OPTION   = 'sl_esf_builtin_templates';
	const BLOCKS   = [ 'property-results', 'related-properties', 'search-form', 'property-amenities', 'property-units', 'property-reviews', 'term-grid', 'favourites' ];
	const SWITCHES = [ 'search', 'archive', 'related', 'single' ];

	/** What the property page's own related list asks for: a carousel of up to six. */
	const PAGE_LIST = [
		'layout' => 'carousel',
		'count'  => 6,
	];

	/** The size the property page draws its gallery pictures at (the first is preloaded at this size too). */
	const GALLERY_SIZE = 'large';

	/** The option that holds the default picture behind the heading on listing and search pages (an attachment ID). */
	const HEADER_IMAGE_OPTION = 'sl_esf_listing_header_image';

	/**
	 * How many properties the built-in results page shows. WordPress is told the same number for the page's own list, so
	 * it never finds fewer pages than the grid links to (a page past the end of its own list is a 404).
	 */
	const PER_PAGE = 12;

	/**
	 * Whether the related-properties list has been drawn for the property page being shown (by the automatic list, the
	 * block, the shortcode or the Elementor list's place), so it is drawn once.
	 *
	 * @var bool
	 */
	private static $related_drawn = false;

	/**
	 * Whether the page's list was first drawn by a replaced Elementor list. Those may each draw their own copy (a desktop list and
	 * a mobile list); a list drawn by anything else (the shortcode, the block, the page's end) leaves no room for them.
	 *
	 * @var bool
	 */
	private static $related_drawn_by_widget = false;

	/**
	 * How many Elementor widgets are being drawn right now (a Post Content widget draws the property's content inside one).
	 *
	 * @var int
	 */
	private static $widget_depth = 0;

	/**
	 * The sort the address asked for (orderby and order), as the page's own list saw it before WordPress filled in a default.
	 *
	 * @var array
	 */
	private static $requested_sort = [];

	/**
	 * Whether the grid just drawn was asked for a page it has none of (past its last page).
	 *
	 * @var bool
	 */
	private static $past_last_page = false;

	/**
	 * Whether the results grid drawn for this page has no such page: the page is a 404.
	 */
	public static function past_last_page(): bool {
		return self::$past_last_page;
	}

	/**
	 * The picture to show behind the heading of the listing or search page being drawn: the term's own featured picture
	 * on a destination or collection page (an amenity's picture is its small icon, so amenity pages use the default), else
	 * the default picture from Settings > Property templates, else 0.
	 */
	public static function header_image_id(): int {
		if ( is_tax( array( 'collections', 'destinations' ) ) ) {
			$term = get_queried_object();
			if ( $term instanceof WP_Term ) {
				$own = (int) sl_esf_field( 'featured_image', $term->term_id, 'term' );
				if ( $own > 0 && 'attachment' === get_post_type( $own ) ) {
					return $own;
				}
			}
		}

		$default = absint( get_option( self::HEADER_IMAGE_OPTION, 0 ) );

		return ( $default > 0 && 'attachment' === get_post_type( $default ) ) ? $default : 0;
	}

	/**
	 * Which request (search results or listing) the page being built is.
	 *
	 * @var string|null
	 */
	private static $kind = null;

	public function __construct() {
		add_action( 'init', [ $this, 'register' ] );
		add_action( 'wp_enqueue_scripts', [ $this, 'enqueue_for_page' ] );
		add_filter( 'template_include', [ $this, 'use_built_in_page' ], 20 );
		add_filter( 'body_class', [ $this, 'add_body_class' ] );
		add_action( 'pre_get_posts', [ $this, 'match_page_size' ], 99 );
		add_filter( 'pre_handle_404', [ $this, 'keep_built_in_pages' ], 10, 2 );
		add_action( 'template_redirect', [ $this, 'answer_head_request' ], 1 );
		add_filter( 'the_content', [ $this, 'append_related' ], 20 );
		add_filter( 'elementor/query/query_args', [ $this, 'empty_elementor_related_list' ], 10, 2 );
		add_action( 'elementor/frontend/widget/before_render', [ $this, 'start_emptying_queries' ] );
		add_action( 'elementor/widget/before_render_content', [ $this, 'draw_related_in_widget' ] );
		add_action( 'elementor/frontend/widget/after_render', [ $this, 'finish_widget' ] );
		add_filter( 'elementor/widget/render_content', [ $this, 'blank_elementor_related_list' ], 10, 2 );
		add_action( 'elementor/theme/after_do_single', [ $this, 'append_related_to_elementor_page' ] );
		add_shortcode( 'hiraste_related_properties', [ $this, 'render_related_shortcode' ] );
		add_shortcode( 'hiraste_property_results', [ $this, 'render_results_shortcode' ] );
	}

	/**
	 * Registers the styles and the two blocks.
	 */
	public function register(): void {
		wp_register_style( 'sl-esf-property-cards', SL_ESF_PLUGIN_URL . 'assets/sl-esf-property-cards.css', [], SL_ESF_VERSION );
		// The named colours, fonts and measures come from the section blocks' tokens (registered by SL_ESF_Blocks on init).
		wp_register_style( 'sl-esf-property-page', SL_ESF_PLUGIN_URL . 'assets/sl-esf-property-page.css', [ 'sl-esf-block-tokens', 'sl-esf-property-cards' ], SL_ESF_VERSION );

		foreach ( self::BLOCKS as $name ) {
			$dir = SL_ESF_PLUGIN_DIR . 'blocks/' . $name;
			if ( is_dir( $dir ) ) {
				register_block_type( $dir );
			}
		}
	}

	/**
	 * Whether a switch is on.
	 *
	 * @param string $key search, archive, related or single.
	 */
	public static function is_on( string $key ): bool {
		$saved = get_option( self::OPTION, [] );
		$on    = is_array( $saved ) && ! empty( $saved[ $key ] );

		return (bool) apply_filters( 'sl_esf_builtin_template_on', $on, $key );
	}

	/**
	 * What the page being asked for is: 'search' (property search results), 'archive' (the property listing, or a
	 * destination, collection or amenity), 'single' (one property's own page), or '' for anything else.
	 */
	public static function request_kind(): string {
		if ( null !== self::$kind && did_action( 'wp' ) ) {
			return self::$kind;
		}

		$kind = '';
		if ( ! is_admin() && did_action( 'wp' ) && ! is_feed() ) {
			// WordPress hands the post type back as a list when the address names one (?post_type=property).
			if ( is_search() && in_array( 'property', (array) get_query_var( 'post_type' ), true ) ) {
				$kind = 'search';
			} elseif ( is_post_type_archive( 'property' ) || is_tax( SL_ESF_Results_Query::TAXONOMIES ) ) {
				$kind = 'archive';
			} elseif ( is_singular( 'property' ) ) {
				$kind = 'single';
			}
		}

		if ( did_action( 'wp' ) ) {
			self::$kind = $kind;
		}

		return $kind;
	}

	/**
	 * Whether the built-in page should be used for this request: the page is a search, a listing or a property page,
	 * its switch is on, and nobody is editing it in Elementor.
	 */
	public static function built_in_page_wanted(): bool {
		$kind = self::request_kind();

		return '' !== $kind && self::kind_is_built_in( $kind );
	}

	/**
	 * Whether a kind of page (search, archive or single) uses the built-in page: its switch is on and nobody is editing it in Elementor.
	 *
	 * @param string $kind search, archive or single.
	 */
	private static function kind_is_built_in( string $kind ): bool {
		if ( ! self::is_on( $kind ) ) {
			return false;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only tells an Elementor editor view apart.
		return ! isset( $_GET['elementor-preview'] );
	}

	/**
	 * Whether the built-in results page (a search or a listing, not a property page) is used for this request.
	 */
	private static function results_page_wanted(): bool {
		return in_array( self::request_kind(), [ 'search', 'archive' ], true ) && self::built_in_page_wanted();
	}

	/**
	 * Gives the page's own list the same page size as the built-in grid, so the last page of results is not a 404.
	 *
	 * @param WP_Query $query A list of posts about to be asked for.
	 */
	public function match_page_size( $query ): void {
		$kind = $query instanceof WP_Query ? self::query_kind( $query ) : '';

		if ( '' !== $kind && self::kind_is_built_in( $kind ) ) {
			$query->set( 'posts_per_page', self::per_page() );

			// Read the sort before WordPress fills in its own default: the shuffle hook (priority 30) has already turned "no sort"
			// into the shuffle, which is not a request.
			$orderby = $query->get( 'orderby' );
			$order   = $query->get( 'order' );
			$sort    = [];
			if ( ! empty( $orderby ) && ( ! function_exists( 'sl_esf_get_shuffle_orderby' ) || sl_esf_get_shuffle_orderby() !== $orderby ) ) {
				$sort['orderby'] = $orderby;
			}
			if ( is_array( $order ) || in_array( strtoupper( (string) $order ), [ 'ASC', 'DESC' ], true ) ) {
				$sort['order'] = $order;
			}
			self::$requested_sort = $sort;

			// WordPress lets this override posts_per_page on archives and searches; 0 turns the override off.
			$query->set( 'posts_per_archive_page', 0 );

			// Cards that the page's own list does not find (it searches words in titles and content, the grid also names and
			// destinations) are not a missing page: see keep_built_in_pages().
		}
	}

	/**
	 * How many properties a built-in results page shows.
	 */
	public static function per_page(): int {
		return max( 1, min( absint( apply_filters( 'sl_esf_builtin_per_page', self::PER_PAGE ) ), 48 ) );
	}

	/**
	 * WordPress never runs the page template for a HEAD request (a link checker's), so the template cannot say 404 for a page
	 * past the grid's last page. Ask the grid's question here instead, for those requests only.
	 */
	public function answer_head_request(): void {
		if ( ! isset( $_SERVER['REQUEST_METHOD'] ) || 'HEAD' !== $_SERVER['REQUEST_METHOD'] || ! self::results_page_wanted() || SL_ESF_Results_Query::current_page() < 2 ) {
			return;
		}

		$args                  = SL_ESF_Results_Query::args( self::per_page() );
		$args['fields']        = 'ids';
		$args['no_found_rows'] = true;
		$query                 = new WP_Query( $args );
		if ( ! $query->posts ) {
			global $wp_query;
			$wp_query->set_404();
			status_header( 404 );
			nocache_headers();
		}
	}

	/**
	 * Which built-in page (search or archive) a main query is for, or '' for any other list.
	 *
	 * @param WP_Query $query A list of posts.
	 */
	private static function query_kind( WP_Query $query ): string {
		if ( ! $query->is_main_query() || is_admin() || $query->is_feed() ) {
			return '';
		}
		if ( $query->is_search() && in_array( 'property', (array) $query->get( 'post_type' ), true ) ) {
			return 'search';
		}
		if ( $query->is_post_type_archive( 'property' ) || $query->is_tax( SL_ESF_Results_Query::TAXONOMIES ) ) {
			return 'archive';
		}

		return '';
	}

	/**
	 * WordPress sends a 404 for a page past the end of the page's own list, but the built-in grid asks a wider question (names,
	 * destinations, the search form's guests and units) with its own page count. So WordPress does not decide here: the page
	 * draws its grid first, and answers 404 itself when the grid has no such page (see the page template).
	 *
	 * @param bool          $preempt  Whether something has already decided.
	 * @param WP_Query|null $wp_query The page's list.
	 * @return bool
	 */
	public function keep_built_in_pages( $preempt, $wp_query = null ) {
		if ( $preempt || ! $wp_query instanceof WP_Query || ! $wp_query->is_paged() || $wp_query->post_count > 0 ) {
			return $preempt;
		}

		$kind = self::query_kind( $wp_query );

		return '' !== $kind && self::kind_is_built_in( $kind ) ? true : $preempt;
	}

	/**
	 * Loads the card styles in the head of the pages that use them, and the property page's own styles and script on it.
	 */
	public function enqueue_for_page(): void {
		if ( self::built_in_page_wanted() || ( is_singular( 'property' ) && self::is_on( 'related' ) ) ) {
			wp_enqueue_style( 'sl-esf-property-cards' );
		}
		if ( 'single' === self::request_kind() && self::built_in_page_wanted() ) {
			// The amenities, unit and review cards and the carousel are styled and driven by the plugin's front-end files.
			wp_enqueue_style( 'sl-esf-frontend' );
			wp_enqueue_script( 'sl-esf-frontend' );
			wp_enqueue_style( 'sl-esf-property-page' );
		}
	}

	/**
	 * Swaps the page's template for the built-in one.
	 *
	 * @param string $template The template WordPress chose.
	 */
	public function use_built_in_page( $template ) {
		if ( ! self::built_in_page_wanted() ) {
			return $template;
		}

		$file = SL_ESF_PLUGIN_DIR . ( 'single' === self::request_kind() ? 'templates/property-single.php' : 'templates/property-results.php' );

		return is_readable( $file ) ? $file : $template;
	}

	/**
	 * Draws a classic theme's header and says whether the page must open its own main element. A theme's header may open
	 * it already (the Enhance theme's does): the page then goes inside it, so there is one main element.
	 *
	 * @return bool True when the page opens its own main element.
	 */
	public static function open_classic_header(): bool {
		ob_start();
		get_header();
		$header = (string) ob_get_clean();
		echo $header; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The theme's own header.

		return preg_match_all( '/<main[\s>]/i', $header ) <= preg_match_all( '#</main\s*>#i', $header );
	}

	/**
	 * What stands where the results go in the markup of a block theme's page (see block_theme_markup()).
	 */
	const MAIN_TOKEN = '<!--sl-esf-main-->';

	/**
	 * The block theme's page for this request, drawn before the page head is printed (as WordPress does for its own block
	 * templates), so the scripts its blocks need (the menu's, for one) are known to the head and footer.
	 *
	 * It is the template WordPress picked for the page (a search, an archive, a destination) with its header and footer parts,
	 * and the blocks around them (a sticky group, say), kept just as they are, and the template's own content (the main
	 * block, a query loop) replaced by MAIN_TOKEN, once. A header or footer the template does not hold falls back to the
	 * theme's part named "header" or "footer", each on its own.
	 *
	 * @return string The markup, holding MAIN_TOKEN where the results go.
	 */
	public static function block_theme_markup(): string {
		global $_wp_current_template_content;

		$placed = false;
		$found  = [ 'header' => null, 'footer' => null ];
		$blocks = [];

		if ( is_string( $_wp_current_template_content ) && '' !== $_wp_current_template_content ) {
			foreach ( parse_blocks( $_wp_current_template_content ) as $block ) {
				$kept = self::keep_template_chrome( $block, $placed, $found );
				if ( null !== $kept ) {
					$blocks[] = $kept;
				}
			}
		}

		$default = function ( string $area ): array {
			return [
				'blockName'    => 'core/template-part',
				'attrs'        => [ 'slug' => $area, 'tagName' => $area ],
				'innerBlocks'  => [],
				'innerHTML'    => '',
				'innerContent' => [],
			];
		};

		if ( ! $placed ) {
			// A template with nothing of its own to replace (or no template to read): its parts around the results.
			$blocks = [ $found['header'] ?? $default( 'header' ), self::main_marker(), $found['footer'] ?? $default( 'footer' ) ];
		} else {
			// A part the template does not hold (or holds only inside a pattern, which is not opened here) is the theme's own.
			if ( null === $found['header'] ) {
				array_unshift( $blocks, $default( 'header' ) );
			}
			if ( null === $found['footer'] ) {
				$blocks[] = $default( 'footer' );
			}
		}

		return implode( '', array_map( 'render_block', $blocks ) );
	}

	private static function main_marker(): array {
		return [
			'blockName'    => null,
			'attrs'        => [],
			'innerBlocks'  => [],
			'innerHTML'    => self::MAIN_TOKEN,
			'innerContent' => [ self::MAIN_TOKEN ],
		];
	}

	/**
	 * Keeps what holds a header or footer part (the part itself, and each block around it), and swaps the first block that is
	 * the template's own content for the results marker; the rest of that content is left out.
	 *
	 * @param array $block  A parsed block of the template.
	 * @param bool  $placed Whether the results marker has been placed yet.
	 * @param array $found  The first header part and the last footer part met so far.
	 * @return array|null The block to draw, or null to leave it out.
	 */
	private static function keep_template_chrome( array $block, bool &$placed, array &$found ): ?array {
		$name = $block['blockName'] ?? null;
		if ( null === $name && '' === trim( (string) ( $block['innerHTML'] ?? '' ) ) ) {
			return null;
		}

		$area = self::chrome_area( $block );
		if ( '' !== $area ) {
			if ( 'header' === $area && null === $found['header'] ) {
				$found['header'] = $block;
			} elseif ( 'footer' === $area ) {
				$found['footer'] = $block;
			}

			return $block;
		}

		if ( in_array( $name, [ 'core/spacer', 'core/separator' ], true ) ) {
			return $block;
		}

		if ( ! empty( $block['innerBlocks'] ) && self::holds_chrome( $block['innerBlocks'] ) ) {
			// Keep the block and its own markup; only what is inside it changes.
			$children = [];
			$content  = [];
			$index    = 0;
			foreach ( (array) $block['innerContent'] as $chunk ) {
				if ( null !== $chunk ) {
					$content[] = $chunk;
					continue;
				}
				$kept = self::keep_template_chrome( $block['innerBlocks'][ $index++ ], $placed, $found );
				if ( null !== $kept ) {
					$children[] = $kept;
					$content[]  = null;
				}
			}
			$block['innerBlocks']  = $children;
			$block['innerContent'] = $content;

			return $block;
		}

		if ( ! $placed ) {
			$placed = true;

			return self::main_marker();
		}

		return null;
	}

	/**
	 * @param array[] $blocks Parsed blocks.
	 */
	private static function holds_chrome( array $blocks ): bool {
		foreach ( $blocks as $block ) {
			if ( '' !== self::chrome_area( $block ) || ( ! empty( $block['innerBlocks'] ) && self::holds_chrome( $block['innerBlocks'] ) ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * 'header' or 'footer' for a template part block that is the page's header or footer, else ''. A part is one by its area
	 * (the block's own, else the one the theme gives the part it names), else by the tag the block draws as, else by its name.
	 *
	 * @param array $block A parsed block.
	 */
	private static function chrome_area( array $block ): string {
		if ( 'core/template-part' !== ( $block['blockName'] ?? '' ) ) {
			return '';
		}

		$attrs = (array) ( $block['attrs'] ?? [] );
		$area  = self::template_part_area( $attrs );
		if ( in_array( $area, [ 'header', 'footer' ], true ) ) {
			return $area;
		}
		if ( ! empty( $attrs['tagName'] ) && in_array( $attrs['tagName'], [ 'header', 'footer' ], true ) ) {
			return (string) $attrs['tagName'];
		}
		foreach ( [ 'header', 'footer' ] as $guess ) {
			if ( 0 === strpos( (string) ( $attrs['slug'] ?? '' ), $guess ) ) {
				return $guess;
			}
		}

		return '';
	}

	/**
	 * The area a template part block is in: the one the block sets, else the one the theme gives the part it names (a part like
	 * "vertical-header" is named in the theme's theme.json); '' when neither says.
	 *
	 * @param array $attrs The template part block's attributes.
	 */
	private static function template_part_area( array $attrs ): string {
		if ( ! empty( $attrs['area'] ) ) {
			return (string) $attrs['area'];
		}

		$slug = (string) ( $attrs['slug'] ?? '' );
		if ( '' === $slug ) {
			return '';
		}

		$theme    = ! empty( $attrs['theme'] ) ? (string) $attrs['theme'] : get_stylesheet();
		$template = get_block_template( $theme . '//' . $slug, 'wp_template_part' );

		return $template && ! empty( $template->area ) ? (string) $template->area : '';
	}

	/**
	 * @param string[] $classes Body classes.
	 * @return string[]
	 */
	public function add_body_class( $classes ) {
		if ( self::built_in_page_wanted() ) {
			$classes[] = 'sl-esf-built-in-page';
			if ( 'single' === self::request_kind() ) {
				$classes[] = 'sl-esf-built-in-property';
			}
		}

		return $classes;
	}

	/**
	 * Related properties after a property's own content, when that switch is on.
	 *
	 * @param string $content The content.
	 * @return string
	 */
	public function append_related( $content ) {
		// Only the page's own content: an excerpt is built by running this filter too (SEO tags in the head, an excerpt
		// widget), and must neither carry the list nor use up the one place it is drawn.
		if ( self::$related_drawn || doing_filter( 'get_the_excerpt' ) || doing_action( 'wp_head' ) || is_admin() || ! self::is_on( 'related' ) || ! is_singular( 'property' ) || ! is_main_query() ) {
			return $content;
		}
		if ( get_the_ID() !== get_queried_object_id() ) {
			return $content;
		}
		// Inside an Elementor widget (a Post Content widget): the page's template draws the list where its related grid is
		// (or at its end, below), so the list is not tacked on to the content.
		if ( self::$widget_depth > 0 ) {
			return $content;
		}

		// A list the page already drew (the block, the shortcode, or the Elementor list's place) is marked as drawn by
		// render_related(), so it is not drawn twice.
		return $content . self::render_related( get_the_ID(), self::PAGE_LIST );
	}

	/**
	 * Whether an Elementor widget is the related list built on the single-property-related-loop-item template, which the
	 * built-in list replaces (the related switch is on, on a property page).
	 *
	 * @param mixed $widget The Elementor widget.
	 */
	private static function is_replaced_related_list( $widget ): bool {
		if ( ! is_object( $widget ) || ! method_exists( $widget, 'get_name' ) || ! is_singular( 'property' ) || ! self::is_on( 'related' ) ) {
			return false;
		}
		if ( ! in_array( $widget->get_name(), [ 'loop-grid', 'loop-carousel' ], true ) ) {
			return false;
		}

		$template_id = sl_esf_get_template_id_by_slug( 'single-property-related-loop-item' );

		return $template_id && absint( $widget->get_settings( 'template_id' ) ) === $template_id;
	}

	/**
	 * Makes the replaced Elementor related list ask for nothing, so it finds no properties and builds no cards. The
	 * should-render filter below only throws away what Elementor has already drawn, so on its own it would save no time.
	 * This is the list's own query (read when the list asks for its posts, whatever settings Elementor cached earlier).
	 *
	 * @param array  $query_args The list's WP_Query arguments.
	 * @param object $widget     The Elementor widget asking.
	 * @return array
	 */
	public function empty_elementor_related_list( $query_args, $widget = null ) {
		if ( ! is_array( $query_args ) || ! self::is_replaced_related_list( $widget ) ) {
			return $query_args;
		}

		$query_args['post_type']      = 'sl_esf_no_such_type';
		$query_args['post__in']       = [ 0 ];
		$query_args['posts_per_page'] = 1;
		$query_args['no_found_rows']  = true;

		return $query_args;
	}

	/**
	 * While the replaced Elementor related list draws, every other list of posts it asks for finds nothing. Its own query
	 * is emptied above, but a "current query" list, or a "related" list with a fallback, asks for posts another way and
	 * would still build a card that is then thrown away.
	 *
	 * @param object $widget The Elementor widget about to be drawn.
	 */
	public function start_emptying_queries( $widget ): void {
		++self::$widget_depth;
		if ( self::is_replaced_related_list( $widget ) ) {
			add_action( 'pre_get_posts', [ $this, 'empty_query' ], 1 );
		}
	}

	/**
	 * @param object $widget The Elementor widget that has been drawn.
	 */
	private function stop_emptying_queries( $widget ): void {
		remove_action( 'pre_get_posts', [ $this, 'empty_query' ], 1 );
	}

	/**
	 * @param WP_Query $query A list of posts about to be asked for.
	 */
	public function empty_query( $query ): void {
		if ( $query instanceof WP_Query && ! $query->is_main_query() ) {
			$query->set( 'post_type', 'sl_esf_no_such_type' );
			$query->set( 'post__in', [ 0 ] );
		}
	}

	/**
	 * Leaves the replaced Elementor related list's own content out (it has no cards, but may hold a "nothing found" message).
	 * The built-in list is drawn inside the widget's wrapper just before this (draw_related_in_widget), which runs even when the
	 * widget draws nothing at all, as Elementor skips this filter for a widget with no output.
	 *
	 * @param string $content The widget's drawn content.
	 * @param object $widget  The Elementor widget.
	 * @return string
	 */
	public function blank_elementor_related_list( $content, $widget = null ) {
		return self::is_replaced_related_list( $widget ) ? '' : $content;
	}

	/**
	 * Inside each replaced Elementor related list (a page can hold one for desktop and another for mobile, each with its own
	 * visibility), just before it draws its own content: the built-in list is drawn here, in the widget's own wrapper, so it
	 * keeps the widget's width, spacing and device visibility, and the page keeps its layout whether or not it has a Post
	 * Content widget (and before or after it). Elementor runs this even when the widget then draws nothing, as it skips the
	 * content filter for a widget with no output.
	 *
	 * Elementor opens the widget's inner wrapper (which carries its padding and margins) after this runs, so it is opened
	 * here for the list, when the widget has one.
	 *
	 * @param object $widget The Elementor widget about to draw its content.
	 */
	public function draw_related_in_widget( $widget ): void {
		if ( ! self::is_replaced_related_list( $widget ) ) {
			return;
		}

		// The widget's own lists are emptied while it draws; the built-in list needs its real ones.
		remove_action( 'pre_get_posts', [ $this, 'empty_query' ], 1 );
		$html = self::render_related( absint( get_queried_object_id() ), [ 'in_widget' => true ] + self::PAGE_LIST );
		add_action( 'pre_get_posts', [ $this, 'empty_query' ], 1 );

		if ( '' === $html ) {
			return;
		}

		$inner = ! method_exists( $widget, 'has_widget_inner_wrapper' ) || $widget->has_widget_inner_wrapper();
		if ( $inner ) {
			$html = '<div class="elementor-widget-container">' . $html . '</div>';
		}

		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
	}

	/**
	 * After an Elementor widget: the emptying of the replaced list's queries ends.
	 *
	 * @param object $widget The Elementor widget that has been drawn.
	 */
	public function finish_widget( $widget ): void {
		self::$widget_depth = max( 0, self::$widget_depth - 1 );
		$this->stop_emptying_queries( $widget );
	}

	/**
	 * The end of the single-property template Elementor's theme builder has drawn (not a header or footer, which are drawn
	 * with their own locations), for a template with no related list of its own to take the place of: the built-in list
	 * closes the template, once.
	 */
	public function append_related_to_elementor_page(): void {
		if ( self::$widget_depth > 0 || self::$related_drawn || is_admin() || ! self::is_on( 'related' ) || ! is_singular( 'property' ) || ! is_main_query() ) {
			return;
		}

		echo self::render_related( absint( get_queried_object_id() ), self::PAGE_LIST ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building.
	}

	/**
	 * [hiraste_related_properties] or [hiraste_related_properties count="3" columns="3" heading="You may also like"]
	 *
	 * @param array|string $atts Shortcode attributes.
	 */
	public function render_related_shortcode( $atts ) {
		$atts = shortcode_atts(
			[
				'post_id' => 0,
				'count'   => 3,
				'columns' => 3,
				'heading' => '',
			],
			$atts,
			'hiraste_related_properties'
		);

		return self::render_related( absint( $atts['post_id'] ), $atts );
	}

	/**
	 * [hiraste_property_results] or [hiraste_property_results per_page="12" columns="3" order="shuffle"]
	 *
	 * @param array|string $atts Shortcode attributes.
	 */
	public function render_results_shortcode( $atts ) {
		$atts = shortcode_atts(
			[
				'per_page' => 12,
				'columns'  => 1,
				'order'    => 'shuffle',
				'empty'    => '',
			],
			$atts,
			'hiraste_property_results'
		);

		return self::render_results(
			[
				'perPage'      => $atts['per_page'],
				'columns'      => $atts['columns'],
				'order'        => $atts['order'],
				'emptyMessage' => $atts['empty'],
			]
		);
	}

	/**
	 * The grid of properties a search or listing page asks for, with its page links.
	 *
	 * @param array $attributes perPage (1 to 48), columns (1 to 4), order (shuffle or newest) and emptyMessage.
	 */
	public static function render_results( array $attributes = [] ): string {
		wp_enqueue_style( 'sl-esf-property-cards' );

		$per_page = max( 1, min( absint( $attributes['perPage'] ?? self::per_page() ), 48 ) );
		$columns  = self::columns( $attributes['columns'] ?? 1, 1 );
		$empty    = trim( (string) ( $attributes['emptyMessage'] ?? '' ) );
		if ( '' === $empty ) {
			$empty = __( 'No properties found.', 'blueworx-hiraste-enhancements' );
		}

		$args = SL_ESF_Results_Query::args( $per_page );
		$seed = null;
		$sort = self::requested_sort();
		if ( $sort ) {
			// The address asks for an order (the page's own list follows it): the grid follows it too, and is not shuffled.
			$args = array_merge( $args, $sort );
			if ( 'relevance' === ( $sort['orderby'] ?? '' ) ) {
				$args = self::with_relevance( $args );
			}
		} elseif ( 'newest' !== ( $attributes['order'] ?? 'shuffle' ) && function_exists( 'sl_esf_get_shuffle_seed' ) ) {
			$seed                 = sl_esf_get_shuffle_seed();
			$args['orderby']      = sl_esf_get_shuffle_orderby();
			// Each order number is its own result list, rarely asked for twice: keep them out of a persistent cache.
			$args['cache_results'] = false;
			sl_esf_shuffle_shown();
		}

		$query = new WP_Query( $args );
		$html  = self::open_wrapper( $columns, 'results' );

		if ( ! $query->have_posts() ) {
			self::$past_last_page = SL_ESF_Results_Query::current_page() > 1 && in_array( self::request_kind(), [ 'search', 'archive' ], true );

			return $html . '<p class="sl-esf-results__notice">' . esc_html( $empty ) . '</p></div>';
		}

		self::prime_caches( wp_list_pluck( $query->posts, 'ID' ) );

		$html .= '<div class="sl-esf-results__grid">';
		foreach ( $query->posts as $property ) {
			$html .= '<div class="sl-esf-results__item">' . self::render_card( $property->ID );
			if ( class_exists( 'SL_ESF_Property_Map' ) ) {
				$html .= SL_ESF_Property_Map::render( $property->ID, true );
			}
			$html .= '</div>';
		}
		$html .= '</div>';
		$html .= self::render_pagination( $query, $seed );
		$html .= '</div>';

		return $html;
	}

	/**
	 * Ranks the grid's properties by how well their titles match the search words, as WordPress does. The grid has found its
	 * properties itself (names, destinations), so the words are given only to rank them, never to narrow them again.
	 *
	 * @param array $args The grid's query arguments.
	 * @return array
	 */
	private static function with_relevance( array $args ): array {
		$text = function_exists( 'sl_esf_get_search_text' ) ? sl_esf_get_search_text() : '';
		// Words with a minus in front are left out of a search, so they say nothing about which come first.
		$words = array_filter( preg_split( '/[[:space:]]+/', $text ), static function ( $word ) {
			return '' !== $word && '-' !== $word[0];
		} );
		$text  = implode( ' ', $words );
		if ( '' === $text ) {
			// Nothing to rank by: WordPress would treat it as the default order.
			$args['orderby'] = 'date';

			return $args;
		}

		$args['s']                = $text;
		$args['sl_esf_rank_only'] = 1;
		add_filter( 'posts_search', [ __CLASS__, 'keep_ranking_words_from_narrowing' ], 10, 2 );

		return $args;
	}

	/**
	 * @param string   $search The words' own condition.
	 * @param WP_Query $query  The list being asked for.
	 * @return string
	 */
	public static function keep_ranking_words_from_narrowing( $search, $query ) {
		return $query instanceof WP_Query && $query->get( 'sl_esf_rank_only' ) ? '' : $search;
	}

	/**
	 * The order an address asks for (orderby and/or order), on a search or listing page only; empty when it asks for none, so
	 * the grid shuffles. The main query has already turned a missing order into the shuffle, which is not a request.
	 *
	 * @return array{orderby?: mixed, order?: mixed}
	 */
	private static function requested_sort(): array {
		return in_array( self::request_kind(), [ 'search', 'archive' ], true ) ? self::$requested_sort : [];
	}

	/**
	 * Properties like the one being looked at: the same destination or collection, never the property itself.
	 *
	 * @param int   $property_id The property, or 0 for the page's own.
	 * @param array $attributes  count (1 to 12), columns (1 to 4), heading, and id (the list's own id on the page).
	 */
	public static function render_related( int $property_id = 0, array $attributes = [] ): string {
		if ( ! $property_id ) {
			// A term or page of another kind can share a property's number: only a property page's own object counts.
			$property_id = is_singular( 'property' ) ? absint( get_queried_object_id() ) : absint( get_the_ID() );
		}
		if ( ! $property_id || 'property' !== get_post_type( $property_id ) ) {
			return '';
		}

		// The page's own property: one list on the page, whichever of the template, the block or the shortcode asks first.
		$is_page_own = is_singular( 'property' ) && get_queried_object_id() === $property_id && ! doing_filter( 'get_the_excerpt' ) && ! doing_action( 'wp_head' );
		// (A replaced Elementor list asks for its own copy each: a desktop list and a mobile list both need one.)
		if ( $is_page_own && self::$related_drawn && ( empty( $attributes['in_widget'] ) || ! self::$related_drawn_by_widget ) ) {
			return '';
		}

		$ids = self::related_ids( $property_id, max( 1, min( absint( $attributes['count'] ?? 3 ), 12 ) ) );
		if ( ! $ids ) {
			return '';
		}

		wp_enqueue_style( 'sl-esf-property-cards' );
		self::prime_caches( $ids );

		$heading = trim( (string) ( $attributes['heading'] ?? '' ) );
		if ( '' === $heading ) {
			$heading = __( 'You may also like', 'blueworx-hiraste-enhancements' );
		}

		$columns  = self::columns( $attributes['columns'] ?? 3, 3 );
		$carousel = 'carousel' === ( $attributes['layout'] ?? '' ) && class_exists( 'SL_ESF_Property_Sections' );
		$slides   = [];
		foreach ( $ids as $card_id ) {
			$card = self::render_related_card( $card_id );
			if ( '' !== $card ) {
				$slides[] = $card;
			}
		}
		if ( ! $slides ) {
			return '';
		}

		$id    = sanitize_html_class( (string) ( $attributes['id'] ?? '' ) );
		$html  = '<section class="sl-esf-related"' . ( '' !== $id ? ' id="' . esc_attr( $id ) . '"' : '' ) . '>';
		$html .= '<h2 class="sl-esf-related__heading">' . esc_html( $heading ) . '</h2>';
		$html .= self::open_wrapper( $columns, 'related' );
		if ( $carousel ) {
			// The carousel's own styles and script, wherever the list is drawn (not only on the built-in property page).
			wp_enqueue_style( 'sl-esf-frontend' );
			wp_enqueue_script( 'sl-esf-frontend' );
			// No autoplay: the visitor moves it with the arrows.
			$html .= SL_ESF_Property_Sections::carousel( $slides, [ 'columns' => [ $columns, min( 2, $columns ), 1 ], 'autoplay' => 0 ] );
			$html .= '</div></section>';
		} else {
			$html .= '<div class="sl-esf-results__grid">';
			foreach ( $slides as $slide ) {
				$html .= '<div class="sl-esf-results__item">' . $slide . '</div>';
			}
			$html .= '</div></div></section>';
		}

		if ( $is_page_own ) {
			if ( ! self::$related_drawn ) {
				self::$related_drawn_by_widget = ! empty( $attributes['in_widget'] );
			}
			self::$related_drawn = true;
		}

		return $html;
	}

	/**
	 * The pictures a property page's gallery shows, in the order they were saved: the gallery's own, or the featured image
	 * alone when the gallery has none (or none that is a picture). Empty when there is neither.
	 *
	 * @param int $property_id The property.
	 * @return int[] Attachment ids.
	 */
	public static function gallery_ids( int $property_id ): array {
		$ids = array_values( array_filter( (array) sl_esf_field( 'image_gallery', $property_id ), 'wp_attachment_is_image' ) );
		if ( ! $ids ) {
			$featured = (int) get_post_thumbnail_id( $property_id );
			$ids      = $featured && wp_attachment_is_image( $featured ) ? [ $featured ] : [];
		}

		return array_values( array_unique( array_map( 'absint', $ids ) ) );
	}

	/**
	 * The ids of the related properties, newest first.
	 *
	 * @param int $property_id The property.
	 * @param int $count       How many.
	 * @return int[]
	 */
	public static function related_ids( int $property_id, int $count ): array {
		$clauses = [];
		foreach ( [ 'destinations', 'collections' ] as $taxonomy ) {
			$terms = get_the_terms( $property_id, $taxonomy );
			if ( is_array( $terms ) && $terms ) {
				$clauses[] = [
					'taxonomy' => $taxonomy,
					'field'    => 'term_id',
					'terms'    => wp_list_pluck( $terms, 'term_id' ),
				];
			}
		}
		if ( ! $clauses ) {
			return [];
		}

		$query = new WP_Query(
			[
				'post_type'              => 'property',
				'post_status'            => 'publish',
				'posts_per_page'         => $count,
				'post__not_in'           => [ $property_id ],
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'ignore_sticky_posts'    => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query -- Two small clauses on indexed term tables.
				'tax_query'              => array_merge( [ 'relation' => 'OR' ], $clauses ),
			]
		);

		return array_map( 'absint', $query->posts );
	}

	/**
	 * Loads the properties' fields, terms and units in a few queries rather than one for each card.
	 *
	 * @param int[] $property_ids The properties on show.
	 */
	private static function prime_caches( array $property_ids ): void {
		$property_ids = array_values( array_filter( array_map( 'absint', $property_ids ) ) );
		if ( ! $property_ids ) {
			return;
		}

		update_meta_cache( 'post', $property_ids );
		update_object_term_cache( $property_ids, 'property' );

		$unit_ids = [];
		foreach ( $property_ids as $property_id ) {
			$unit_ids = array_merge( $unit_ids, sl_esf_get_property_unit_ids( $property_id ) );
		}
		if ( $unit_ids ) {
			update_meta_cache( 'post', array_values( array_unique( $unit_ids ) ) );
		}

		self::prime_amenity_icons( $property_ids );
	}

	/**
	 * Loads the amenity terms' picture settings and the pictures themselves for all the cards at once, so each card does not ask for its own.
	 *
	 * @param int[] $property_ids The properties on show.
	 */
	public static function prime_amenity_icons( array $property_ids ): void {
		$property_ids = array_values( array_filter( array_map( 'absint', $property_ids ) ) );
		if ( ! $property_ids ) {
			return;
		}

		update_object_term_cache( $property_ids, 'property' );
		$term_ids = [];
		foreach ( $property_ids as $property_id ) {
			$terms = get_the_terms( $property_id, 'amenities' );
			if ( is_array( $terms ) ) {
				$term_ids = array_merge( $term_ids, wp_list_pluck( $terms, 'term_id' ) );
			}
		}
		$term_ids = array_values( array_unique( array_map( 'absint', $term_ids ) ) );
		if ( ! $term_ids ) {
			return;
		}

		update_termmeta_cache( $term_ids );
		$icon_ids = [];
		foreach ( $term_ids as $term_id ) {
			$icon_ids[] = absint( get_term_meta( $term_id, 'featured_image', true ) );
		}
		$icon_ids = array_values( array_filter( array_unique( $icon_ids ) ) );
		if ( $icon_ids ) {
			_prime_post_caches( $icon_ids, false, true );
		}
	}

	/**
	 * One property's card.
	 *
	 * @param int $property_id The property.
	 */
	public static function render_card( int $property_id ): string {
		$title = get_the_title( $property_id );
		$link  = get_permalink( $property_id );
		if ( '' === $title || ! $link ) {
			return '';
		}

		$place = '';
		$terms = get_the_terms( $property_id, 'destinations' );
		if ( is_array( $terms ) && $terms ) {
			$place = implode( ', ', wp_list_pluck( $terms, 'name' ) );
		}

		// Live shows the location field; the destination names stand in when it is empty.
		$location = trim( (string) sl_esf_field( 'location', $property_id ) );
		if ( '' !== $location ) {
			$place = $location;
		}
		$price = trim( (string) sl_esf_field( 'pricing_overview', $property_id ) );

		$amenities = class_exists( 'SL_ESF_Property_Sections' ) ? SL_ESF_Property_Sections::amenities( $property_id, [ 'limit' => 8, 'columns' => 2 ] ) : '';

		$image = get_the_post_thumbnail( $property_id, 'medium_large', [ 'class' => 'sl-esf-card__image', 'loading' => 'lazy', 'alt' => '' ] );

		// The property's own Google Maps link first; else directions to its saved position; else no link.
		$map_link = esc_url_raw( trim( (string) sl_esf_field( 'google_map_link', $property_id ) ) );
		if ( '' === $map_link && class_exists( 'SL_ESF_Property_Map' ) ) {
			$point = SL_ESF_Property_Map::get_location( $property_id );
			if ( $point ) {
				$map_link = add_query_arg(
					[
						'api'         => 1,
						'destination' => $point['lat'] . ',' . $point['lng'],
					],
					'https://www.google.com/maps/dir/'
				);
			}
		}

		$favourite = shortcode_exists( 'favourite_button' ) ? do_shortcode( '[favourite_button post_id="' . absint( $property_id ) . '" label="' . str_replace( [ '"', '[', ']' ], '', wp_strip_all_tags( $title ) ) . '"]' ) : '';

		ob_start();
		?>
		<article class="sl-esf-card">
			<div class="sl-esf-card__media">
				<a class="sl-esf-card__media-link" href="<?php echo esc_url( $link ); ?>" tabindex="-1" aria-hidden="true">
					<?php echo '' !== $image ? $image : '<span class="sl-esf-card__image sl-esf-card__image--empty"></span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress builds and escapes the picture tag itself (with its srcset, which wp_kses_post would remove). ?>
					</a>
				<?php if ( '' !== $favourite ) : ?>
					<span class="sl-esf-card__favourite"><?php echo $favourite; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?></span>
				<?php endif; ?>
			</div>
			<div class="sl-esf-card__body">
				<h3 class="sl-esf-card__title"><a href="<?php echo esc_url( $link ); ?>"><?php echo esc_html( $title ); ?></a></h3>
				<?php if ( '' !== $price ) : ?>
					<p class="sl-esf-card__price"><?php echo esc_html( $price ); ?></p>
				<?php endif; ?>
				<?php if ( '' !== $place ) : ?>
					<p class="sl-esf-card__place"><?php echo esc_html( $place ); ?></p>
				<?php endif; ?>
				<?php if ( '' !== $amenities ) : ?>
					<div class="sl-esf-card__amenities"><?php echo $amenities; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?></div>
				<?php endif; ?>
				<?php if ( '' !== $map_link ) : ?>
					<hr class="sl-esf-card__rule" />
					<a class="sl-esf-card__map" href="<?php echo esc_url( $map_link ); ?>" target="_blank" rel="noopener">
						<svg class="sl-esf-card__map-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>
						<span><?php esc_html_e( 'View on map', 'blueworx-hiraste-enhancements' ); ?></span>
					</a>
				<?php endif; ?>
				<div class="sl-esf-card__actions">
					<a class="sl-esf-card__view" href="<?php echo esc_url( $link ); ?>"><?php esc_html_e( 'View property', 'blueworx-hiraste-enhancements' ); ?></a>
				</div>
			</div>
		</article>
		<?php

		return trim( (string) ob_get_clean() );
	}

	/**
	 * One property's card in the related list ("People Also Like"): photo, then a panel over its lower part with the name,
	 * tagline, units, guests and bedrooms, and More info. No price, map link or heart.
	 *
	 * @param int $property_id The property.
	 */
	public static function render_related_card( int $property_id ): string {
		$title = get_the_title( $property_id );
		$link  = get_permalink( $property_id );
		if ( '' === $title || ! $link ) {
			return '';
		}

		$image   = get_the_post_thumbnail( $property_id, 'medium_large', [ 'class' => 'sl-esf-related-card__image', 'loading' => 'lazy', 'alt' => '' ] );
		$tagline = trim( (string) sl_esf_field( 'tagline', $property_id ) );

		$icons = [
			'total_units'    => [ __( 'Units', 'blueworx-hiraste-enhancements' ), '<path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01"/><path d="M9 12v.01"/><path d="M9 15v.01"/><path d="M9 18v.01"/>' ],
			'total_guests'   => [ __( 'Guests', 'blueworx-hiraste-enhancements' ), '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' ],
			'total_bedrooms' => [ __( 'Bedrooms', 'blueworx-hiraste-enhancements' ), '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>' ],
		];
		$facts = '';
		foreach ( $icons as $field => $fact ) {
			$value = trim( (string) sl_esf_field( $field, $property_id ) );
			if ( '' === $value ) {
				continue;
			}
			$facts .= '<li class="sl-esf-related-card__fact">'
				. '<svg class="sl-esf-related-card__fact-icon" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' . $fact[1] . '</svg>'
				. '<span class="sl-esf-related-card__fact-value">' . esc_html( $value ) . '</span>'
				. '<span class="sl-esf-related-card__fact-label">' . esc_html( $fact[0] ) . '</span>'
				. '</li>';
		}

		ob_start();
		?>
		<article class="sl-esf-related-card">
			<a class="sl-esf-related-card__media" href="<?php echo esc_url( $link ); ?>" tabindex="-1" aria-hidden="true">
				<?php echo '' !== $image ? $image : '<span class="sl-esf-related-card__image sl-esf-related-card__image--empty"></span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WordPress builds and escapes the picture tag itself. ?>
			</a>
			<div class="sl-esf-related-card__panel">
				<h3 class="sl-esf-related-card__title"><a href="<?php echo esc_url( $link ); ?>"><?php echo esc_html( $title ); ?></a></h3>
				<?php if ( '' !== $tagline ) : ?>
					<p class="sl-esf-related-card__tagline"><?php echo esc_html( $tagline ); ?></p>
				<?php endif; ?>
				<?php if ( '' !== $facts ) : ?>
					<ul class="sl-esf-related-card__facts"><?php echo $facts; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped while building. ?></ul>
				<?php endif; ?>
				<a class="sl-esf-related-card__more" href="<?php echo esc_url( $link ); ?>"><?php esc_html_e( 'More info', 'blueworx-hiraste-enhancements' ); ?></a>
			</div>
		</article>
		<?php

		return trim( (string) ob_get_clean() );
	}

	/**
	 * The page links under a grid of results.
	 *
	 * @param WP_Query $query The results.
	 * @param int|null $seed  The order number the page used.
	 */
	private static function render_pagination( WP_Query $query, $seed = null ): string {
		if ( $query->max_num_pages < 2 ) {
			return '';
		}

		$links = paginate_links(
			[
				// Unescaped here: paginate_links() escapes each link itself, and an already-escaped base turns
				// "&" into "&#038;", which breaks the added query args into a fragment.
				'base'      => str_replace( 999999999, '%#%', get_pagenum_link( 999999999, false ) ),
				'format'    => '',
				'current'   => SL_ESF_Results_Query::current_page(),
				'total'     => $query->max_num_pages,
				'type'      => 'list',
				'prev_text' => __( 'Previous', 'blueworx-hiraste-enhancements' ),
				'next_text' => __( 'Next', 'blueworx-hiraste-enhancements' ),
				'add_args'  => SL_ESF_Results_Query::pagination_args( $seed ),
			]
		);

		if ( ! $links ) {
			return '';
		}

		return '<nav class="sl-esf-results__pagination" aria-label="' . esc_attr__( 'Property results pagination', 'blueworx-hiraste-enhancements' ) . '">' . wp_kses_post( $links ) . '</nav>';
	}

	/**
	 * The opening of a grid's wrapper, with the column counts it uses on each screen.
	 *
	 * @param int    $columns Columns on a wide screen.
	 * @param string $kind    results or related.
	 */
	private static function open_wrapper( int $columns, string $kind ): string {
		return sprintf(
			'<div class="sl-esf-results sl-esf-results--built-in sl-esf-results--columns-%1$d sl-esf-results--%4$s" style="--sl-esf-results-columns-desktop:%1$d;--sl-esf-results-columns-tablet:%2$d;--sl-esf-results-columns-mobile:1;">',
			$columns,
			min( $columns, 2 ),
			1,
			esc_attr( $kind )
		);
	}

	private static function columns( $value, int $fallback = 1 ): int {
		$value = absint( $value );

		return $value >= 1 && $value <= 4 ? $value : $fallback;
	}
}
