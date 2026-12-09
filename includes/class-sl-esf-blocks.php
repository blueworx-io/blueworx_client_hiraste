<?php
/**
 * Section blocks and whole-page layouts, starting with the Social Responsibility page.
 *
 * A page is an ordinary WordPress page made only of these section blocks. The shared page
 * lock (blueworx-page-lock/) stops anyone but an administrator moving, adding or removing a
 * section, while words, images and links stay editable.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

/**
 * Registers the section blocks, their styles and the page layouts built from them.
 */
final class SL_ESF_Blocks {

	/**
	 * Folder names under blocks/, one for each section block.
	 *
	 * @var string[]
	 */
	const SECTIONS = array( 'section-hero', 'section-intro', 'section-photo', 'section-feature', 'section-cards', 'section-criteria', 'section-form' );

	/**
	 * Where the brand typefaces come from (Google Fonts; there are no local font files).
	 *
	 * @var string
	 */
	/**
	 * The same fonts as an address with no semicolons, for the editor canvas: older WordPress (6.2) refuses an
	 * @import whose address holds one.
	 *
	 * @var string
	 */
	const EDITOR_FONTS_URL = 'https://fonts.googleapis.com/css?family=Merriweather:400,700|Nunito+Sans:400,700|Square+Peg&display=swap';

	const FONTS_URL = 'https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Nunito+Sans:wght@400;700&family=Square+Peg&display=swap';

	/**
	 * The pictures that ship with the plugin, as paths inside its images folder.
	 *
	 * @var string[]
	 */
	const BUNDLED_IMAGES = array(
		'social-responsibility/hero.jpg',
		'social-responsibility/wide.jpg',
		'social-responsibility/people.jpg',
		'social-responsibility/places.jpg',
		'social-responsibility/planet.jpg',
		'social-responsibility/destinations.jpg',
		'social-responsibility/collections.jpg',
		'list-with-us/hero.jpg',
		'list-with-us/wide.jpg',
	);

	/**
	 * How many lists of posts (Query Loops) are being drawn right now.
	 *
	 * @var int
	 */
	private $query_depth = 0;

	/**
	 * Hooks registration.
	 */
	public function __construct() {
		$this->query_depth = 0;
		add_action( 'init', array( $this, 'register' ) );
		add_action( 'wp_enqueue_scripts', array( $this, 'load_fonts_for_page' ) );
		add_filter( 'block_editor_settings_all', array( $this, 'add_editor_fonts' ) );
		add_filter( 'default_content', array( $this, 'fill_new_page' ), 10, 2 );
		add_filter( 'default_title', array( $this, 'title_new_page' ), 10, 2 );
		add_filter( 'hello_elementor_page_title', array( $this, 'hide_theme_page_title' ) );
		add_filter( 'body_class', array( $this, 'add_layout_body_class' ) );
		add_filter( 'render_block_data', array( $this, 'upgrade_saved_section' ) );
		add_filter( 'render_block_data', array( $this, 'upgrade_list_with_us_hero' ) );
		add_filter( 'wp_content_img_tag', array( $this, 'keep_photo_title_empty' ), PHP_INT_MAX );
		add_filter( 'render_block_core/post-title', array( $this, 'hide_block_theme_title' ), 10, 3 );
		add_filter( 'pre_render_block', array( $this, 'enter_query' ), 10, 2 );
		add_filter( 'render_block_core/query', array( $this, 'leave_query' ) );
		add_filter( 'wp_insert_post_data', array( $this, 'seed_new_page' ), 5, 2 );
		// After the page lock's own check (priority 10), which keeps the sections themselves in place.
		add_filter( 'wp_insert_post_data', array( $this, 'keep_layout_settings' ), 20, 2 );
		add_filter( 'blueworx_page_lock_new_pages', array( $this, 'lock_layout_pages_only' ), 10, 2 );
	}

	/**
	 * Loads the section fonts in the page's head when the part of the page on show draws a section, so the text
	 * does not shift when they arrive. A section drawn anywhere else loads them when it is drawn.
	 */
	public function load_fonts_for_page(): void {
		$post = is_singular() ? get_queried_object() : null;
		if ( $post instanceof WP_Post && ! post_password_required( $post ) && self::blocks_draw_section( parse_blocks( self::shown_part( $post ) ) ) ) {
			wp_enqueue_style( 'sl-esf-fonts' );
			// In the head too, so the theme's title bar is hidden before it is first drawn.
			wp_enqueue_style( 'sl-esf-block-section' );

			// A hero hidden on some screen sizes: the theme's title is hidden only on the sizes the hero is on.
			$screens = self::hero_title_screens();
			if ( is_string( $screens ) ) {
				wp_add_inline_style( 'sl-esf-block-section', '@media ' . $screens . '{body.hiraste-hero-some-screens .uicore-page-title,body.hiraste-hero-some-screens #uicore-page-title,body.hiraste-hero-some-screens .uicore-page-title-wrapper,body.hiraste-hero-some-screens .page-header,body.hiraste-hero-some-screens .hiraste-theme-title{display:none !important}}' );
			}
		}
	}

	/**
	 * The sections' photos have no hover title. Some plugins give every picture without one the page's name, which then
	 * shows as a tooltip over the photos; this runs last, so the empty title the sections draw stays empty.
	 *
	 * @param string $tag An img tag in the page's content.
	 * @return string
	 */
	public function keep_photo_title_empty( $tag ) {
		if ( ! is_string( $tag ) || false === strpos( $tag, 'hiraste-sr-' ) ) {
			return $tag;
		}
		$img = new WP_HTML_Tag_Processor( $tag );
		if ( $img->next_tag( 'img' ) && 1 === preg_match( '/(?:^|\s)hiraste-sr-(?:hero|photo|cards|feature)__image(?:\s|$)/', (string) $img->get_attribute( 'class' ) ) ) {
			$img->set_attribute( 'title', '' );

			return $img->get_updated_html();
		}

		return $tag;
	}

	/**
	 * A List With Us hero saved before the design changed shows the whole castle tower: its crop is moved up when it is
	 * drawn, as long as it still holds the plugin's own photo and the middle crop it was made with. Nothing saved changes.
	 *
	 * @param mixed $block A parsed block about to be drawn.
	 * @return mixed
	 */
	public function upgrade_list_with_us_hero( $block ) {
		if ( ! is_array( $block ) || 'hiraste/section-hero' !== ( $block['blockName'] ?? '' ) ) {
			return $block;
		}
		$attrs = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
		$url   = self::text_value( $attrs['imageUrl'] ?? '' );
		$path  = self::bundled_picture( $url );
		if ( '' === $path ) {
			$path = ltrim( $url, '/' );
		}
		if ( 'list-with-us/hero.jpg' === $path && '50% 50%' === ( $attrs['imagePosition'] ?? '50% 50%' ) ) {
			$block['attrs']['imagePosition'] = '50% 25%';
		}

		return $block;
	}

	/**
	 * The closing line of the Social Responsibility page, which the design now sets in the bold lead style.
	 */
	const SR_CLOSING_LINE = "Because we believe the best stays leave you with wonderful memories. And we'd like them to leave something positive behind, too.";

	/**
	 * Brings a Social Responsibility page saved before the design changes up to date when it is drawn, without
	 * touching what is saved: WordPress copies the layout into a page when the page is made, so pages made earlier
	 * would otherwise keep the old hero crop, the line above the wide photo and the plain closing line. Only a
	 * section that still holds the plugin's own picture (or the exact closing line) and has no setting of its own is
	 * changed, so edited words and pictures are left alone.
	 *
	 * @param mixed $block A parsed block about to be drawn.
	 * @return mixed
	 */
	public function upgrade_saved_section( $block ) {
		if ( ! is_array( $block ) || ! isset( $block['blockName'] ) ) {
			return $block;
		}
		$attrs = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
		$name  = (string) $block['blockName'];

		if ( 'hiraste/section-hero' === $name || 'hiraste/section-photo' === $name ) {
			$url  = self::text_value( $attrs['imageUrl'] ?? '' );
			$path = self::bundled_picture( $url );
			if ( '' === $path ) {
				$path = ltrim( $url, '/' );
			}
			// The editor's preview fills in a missing setting with its default before asking for the section, so the
			// default is treated as "not set". Both settings are layout, which an editor cannot change.
			if ( 'hiraste/section-hero' === $name && 'social-responsibility/hero.jpg' === $path && '50% 50%' === ( $attrs['imagePosition'] ?? '50% 50%' ) ) {
				$block['attrs']['imagePosition'] = '50% 7%';
			}
			// The wide photo's line follows the page's layout, so it is dropped on a Social Responsibility page even when
			// the photo has been replaced.
			if ( 'hiraste/section-photo' === $name && true === ( $attrs['line'] ?? true ) && ( 'social-responsibility/wide.jpg' === $path || self::is_social_responsibility_page() ) ) {
				$block['attrs']['line'] = false;
			}
		} elseif ( 'hiraste/section-intro' === $name && '' === self::text_value( $attrs['lead'] ?? '' ) && '' !== self::text_value( $attrs['signoff'] ?? '' ) ) {
			$paragraphs = self::text_list( $attrs['paragraphs'] ?? array() );
			$last       = end( $paragraphs );
			if ( is_string( $last ) && str_replace( array( "’", '&#8217;', '&rsquo;' ), "'", $last ) === self::SR_CLOSING_LINE ) {
				array_pop( $paragraphs );
				$block['attrs']['paragraphs'] = $paragraphs;
				$block['attrs']['lead']       = $last;
			}
		}

		return $block;
	}

	/**
	 * Whether the page being drawn is the Social Responsibility layout: a hero, an intro and photo-and-text sections
	 * together (the first version of the layout had no cards), and none of the List With Us ones (the three points, the enquiry form). A page that only
	 * uses one or two of the sections is an ordinary page, and its wide photos are left alone.
	 *
	 * @return bool
	 */
	private static function is_social_responsibility_page(): bool {
		static $found = array();
		$post = get_post();
		if ( ! $post instanceof WP_Post ) {
			return false;
		}
		$key = $post->ID . ':' . md5( (string) $post->post_content );
		if ( ! isset( $found[ $key ] ) ) {
			$blocks         = parse_blocks( (string) $post->post_content );
			$found[ $key ] = self::blocks_have( $blocks, array( 'hiraste/section-hero' ) )
				&& self::blocks_have( $blocks, array( 'hiraste/section-intro' ) )
				&& self::blocks_have( $blocks, array( 'hiraste/section-feature' ) )
				&& ! self::blocks_have( $blocks, array( 'hiraste/section-criteria', 'hiraste/section-form' ) );
		}

		return $found[ $key ];
	}

	/**
	 * Whether any of these blocks, at any depth, is one of these.
	 *
	 * @param array    $blocks Parsed blocks.
	 * @param string[] $names  Block names.
	 * @return bool
	 */
	private static function blocks_have( array $blocks, array $names ): bool {
		foreach ( $blocks as $block ) {
			if ( in_array( (string) ( $block['blockName'] ?? '' ), $names, true ) || ( ! empty( $block['innerBlocks'] ) && self::blocks_have( $block['innerBlocks'], $names ) ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Whether the page being viewed is a whole-page layout: a hero followed by at least one other section (a page
	 * with a lone hero, or one section on its own, is an ordinary page that uses a block).
	 *
	 * @return bool
	 */
	private static function is_full_layout_page(): bool {
		$post = is_singular() ? get_queried_object() : null;
		if ( ! $post instanceof WP_Post || post_password_required( $post ) ) {
			return false;
		}
		$blocks = parse_blocks( self::shown_part( $post ) );

		return self::blocks_have( $blocks, array( 'hiraste/section-hero' ) ) && self::blocks_draw_other_section( $blocks );
	}

	/**
	 * Whether any of these blocks, at any depth, is a section other than the hero and the wide photo that has
	 * something to draw (an empty one is not a section of the page).
	 *
	 * @param array $blocks Parsed blocks.
	 * @return bool
	 */
	private static function blocks_draw_other_section( array $blocks ): bool {
		foreach ( $blocks as $block ) {
			$name = (string) ( $block['blockName'] ?? '' );
			if ( isset( self::LAYOUT_SETTINGS[ $name ] ) && 'hiraste/section-hero' !== $name && 'hiraste/section-photo' !== $name && self::section_draws( $name, is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array() ) ) {
				return true;
			}
			if ( ! empty( $block['innerBlocks'] ) && self::blocks_draw_other_section( $block['innerBlocks'] ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Marks a page whose hero is shown with a body class. The section styles use it to hide a theme's own page-title
	 * bar (UiCore prints one above the content), since the hero is the page's heading. A hero shown on only some
	 * screen sizes gets a class of its own, and the title bar is hidden on those sizes only.
	 *
	 * @param mixed $classes Body classes.
	 * @return mixed
	 */
	public function add_layout_body_class( $classes ) {
		if ( ! is_array( $classes ) ) {
			return $classes;
		}

		$screens = self::hero_title_screens();
		if ( true === $screens ) {
			$classes[] = 'hiraste-layout-page';
		} elseif ( is_string( $screens ) ) {
			$classes[] = 'hiraste-hero-some-screens';
		}
		// Only a whole-page layout (not a page that happens to hold one section) loses the theme's own top line.
		if ( false !== $screens && self::is_full_layout_page() ) {
			$classes[] = 'hiraste-full-layout';
		}

		return $classes;
	}

	/**
	 * Whether any of these blocks, at any depth, is a section with something to draw (a photo with no picture, or
	 * a section with every field empty, draws nothing).
	 *
	 * @param array $blocks Parsed blocks.
	 * @return bool
	 */
	private static function blocks_draw_section( array $blocks ): bool {
		foreach ( $blocks as $block ) {
			$name  = (string) ( $block['blockName'] ?? '' );
			$attrs = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
			if ( isset( self::LAYOUT_SETTINGS[ $name ] ) && self::section_draws( $name, $attrs ) ) {
				return true;
			}
			if ( ! empty( $block['innerBlocks'] ) && self::blocks_draw_section( $block['innerBlocks'] ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Whether a section, as saved, has anything to draw: each section draws nothing when the fields it shows are all empty.
	 *
	 * @param string $name  The section's block name.
	 * @param array  $attrs The section's attributes.
	 * @return bool
	 */
	private static function section_draws( string $name, array $attrs ): bool {
		if ( 'hiraste/section-cards' === $name ) {
			// The cards start with two of their own, so they draw unless the saved ones are all incomplete.
			return ! array_key_exists( 'cards', $attrs ) || self::has_complete_card( $attrs['cards'] );
		}

		if ( 'hiraste/section-criteria' === $name ) {
			foreach ( is_array( $attrs['items'] ?? null ) ? $attrs['items'] : array() as $item ) {
				if ( is_array( $item ) && '' !== self::text_value( $item['title'] ?? '' ) . self::text_value( $item['body'] ?? '' ) ) {
					return true;
				}
			}
		}
		if ( 'hiraste/section-form' === $name ) {
			// The form alone is enough to draw the section.
			// With SureForms off there is no form, so the words decide, as they do in render.php.
			if ( SL_ESF_List_With_Us_Form::is_available() ) {
				$form = (int) ( $attrs['formId'] ?? 0 );
				if ( $form > 0 && SL_ESF_List_With_Us_Form::POST_TYPE === get_post_type( $form ) && 'publish' === get_post_status( $form ) ) {
					return true;
				}
				if ( SL_ESF_List_With_Us_Form::form_id() > 0 ) {
					return true;
				}
			}
		}

		$shown = array(
			'hiraste/section-hero'    => array( 'title', 'imageUrl' ),
			'hiraste/section-photo'   => array( 'imageUrl' ),
			'hiraste/section-intro'   => array( 'eyebrow', 'heading', 'lead', 'signoff' ),
			'hiraste/section-feature' => array( 'eyebrow', 'heading', 'imageUrl', 'highlight', 'listLabel' ),
			'hiraste/section-criteria' => array( 'heading', 'closing', 'signoff' ),
			'hiraste/section-form'    => array( 'heading', 'intro' ),
		);
		foreach ( $shown[ $name ] ?? array() as $key ) {
			if ( '' !== self::text_value( $attrs[ $key ] ?? '' ) ) {
				return true;
			}
		}

		return array() !== self::text_list( $attrs['paragraphs'] ?? array() ) || array() !== self::text_list( $attrs['bullets'] ?? array() );
	}

	/**
	 * Whether any of these cards has both its words and its link, as a card needs to be drawn.
	 *
	 * @param mixed $cards The saved cards.
	 * @return bool
	 */
	private static function has_complete_card( $cards ): bool {
		foreach ( is_array( $cards ) ? $cards : array() as $card ) {
			if ( is_array( $card ) && '' !== self::text_value( $card['label'] ?? '' ) && '' !== self::text_value( $card['url'] ?? '' ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Gives the editor canvas (the post editor and the Site Editor, on every WordPress version) the section
	 * fonts, once: this is the only place the editor gets them.
	 *
	 * @param mixed $settings Editor settings.
	 * @return mixed
	 */
	public function add_editor_fonts( $settings ) {
		if ( is_array( $settings ) ) {
			$settings['styles']   = isset( $settings['styles'] ) && is_array( $settings['styles'] ) ? $settings['styles'] : array();
			$settings['styles'][] = array( 'css' => '@import url("' . esc_url_raw( self::EDITOR_FONTS_URL ) . '");' );
		}

		return $settings;
	}

	/**
	 * The shared page lock locks every new page unless told otherwise. Only pages made from this plugin's
	 * layouts are locked: ones started from a layout (?hiraste_layout=...), or created already holding its
	 * section blocks (a REST or connected-tool write). Every other page on the site is left as it was.
	 *
	 * @param mixed $lock Whether to lock the new page.
	 * @param mixed $post The new page.
	 * @return bool
	 */
	public function lock_layout_pages_only( $lock, $post = null ): bool {
		if ( ! $lock || ! ( $post instanceof WP_Post ) ) {
			return false;
		}

		// Where the BlueWorx theme or another plugin carries the page lock, it sets the site's policy: leave it alone.
		if ( ! self::is_sole_lock_provider() ) {
			return true;
		}

		// Read the way WordPress reads blocks, so spacing in the comments changes nothing and a stray closing comment is not a section.
		return '' !== self::requested_layout( $post ) || self::holds_section( parse_blocks( (string) $post->post_content ) );
	}

	/**
	 * Whether this plugin is the only provider of the page lock on the site: the copy that runs is this plugin's
	 * own, and neither the active theme nor another active plugin carries one. Only then is the lock's
	 * lock-everything default narrowed to this plugin's layouts.
	 *
	 * @return bool
	 */
	private static function is_sole_lock_provider(): bool {
		static $sole = null;
		if ( null !== $sole ) {
			return $sole;
		}

		$running = '';
		if ( class_exists( '\Blueworx\PageLock\v1\Lock' ) ) {
			$file    = ( new ReflectionClass( '\Blueworx\PageLock\v1\Lock' ) )->getFileName();
			$running = is_string( $file ) ? wp_normalize_path( (string) realpath( $file ) ) : '';
		}
		$ours = wp_normalize_path( (string) realpath( SL_ESF_PLUGIN_DIR ) ) . '/blueworx-page-lock/';
		$sole = '' !== $running && 0 === strpos( $running, $ours );

		// Whichever copy of the page lock has been loaded, from the theme, a plugin, a must-use plugin or a folder
		// inside one, is another provider; a copy that was never loaded is not.
		foreach ( get_included_files() as $included ) {
			$included = wp_normalize_path( $included );
			if ( 0 === substr_compare( $included, '/blueworx-page-lock/blueworx-page-lock.php', -42 ) && 0 !== strpos( $included, $ours ) ) {
				$sole = false;
			}
		}

		return $sole;
	}

	/**
	 * The settings that shape a section's layout rather than its words, by block. The editor has no controls
	 * for them; on a locked page they stay as the layout set them, whoever saves (including a save made
	 * straight to the WordPress API).
	 *
	 * @var array<string, string[]>
	 */
	const LAYOUT_SETTINGS = array(
		'hiraste/section-hero'    => array( 'align', 'className', 'anchor', 'imagePosition' ),
		'hiraste/section-intro'   => array( 'align', 'className', 'anchor' ),
		'hiraste/section-photo'   => array( 'align', 'className', 'anchor', 'line' ),
		'hiraste/section-feature' => array( 'align', 'className', 'anchor', 'photoSide', 'band', 'photoHeight' ),
		'hiraste/section-cards'   => array( 'align', 'className', 'anchor' ),
		'hiraste/section-criteria' => array( 'align', 'className', 'anchor' ),
		'hiraste/section-form'    => array( 'align', 'className', 'anchor', 'formId' ),
	);

	/**
	 * On a page the lock applies to, puts each section's layout settings back to what the saved page had, so a
	 * save can change the words, pictures and links but not the photo side, the sand band or the photo height.
	 * Administrators, who may change the layout, are not held to it.
	 *
	 * @param mixed $data    Slashed post data about to be written.
	 * @param mixed $postarr What was asked to be saved.
	 * @return mixed
	 */
	public function keep_layout_settings( $data, $postarr = array() ) {
		$post_id = is_array( $postarr ) ? (int) ( $postarr['ID'] ?? 0 ) : 0;
		if ( ! is_array( $data ) || $post_id <= 0 || ! isset( $data['post_content'] ) || ! class_exists( '\Blueworx\PageLock\v1\Lock' ) || ! \Blueworx\PageLock\v1\Lock::applies( $post_id ) ) {
			return $data;
		}

		$existing = get_post( $post_id );
		if ( ! $existing ) {
			return $data;
		}

		$new = parse_blocks( wp_unslash( (string) $data['post_content'] ) );
		$old = parse_blocks( (string) $existing->post_content );
		$was = array();
		self::collect_sections( $old, $was );
		$now = array();
		self::collect_sections( $new, $now );

		// The lock has already kept the sections in their order; if they still do not pair up, leave the rest to it.
		if ( count( $was ) !== count( $now ) ) {
			return $data;
		}

		$changed = false;
		foreach ( $now as $i => &$block ) {
			if ( $was[ $i ]['blockName'] !== $block['blockName'] ) {
				return $data;
			}
			foreach ( self::LAYOUT_SETTINGS[ $block['blockName'] ] as $setting ) {
				$before = array_key_exists( $setting, $was[ $i ]['attrs'] ) ? $was[ $i ]['attrs'][ $setting ] : null;
				$after  = array_key_exists( $setting, $block['attrs'] ) ? $block['attrs'][ $setting ] : null;
				if ( $before === $after ) {
					continue;
				}
				$changed = true;
				if ( null === $before ) {
					unset( $block['attrs'][ $setting ] );
				} else {
					$block['attrs'][ $setting ] = $before;
				}
			}
			if ( self::keep_visibility( $was[ $i ]['attrs'], $block['attrs'] ) ) {
				$changed = true;
			}
			if ( 'hiraste/section-cards' === $block['blockName'] && self::keep_card_slots( $was[ $i ]['attrs'], $block['attrs'] ) ) {
				$changed = true;
			}
			if ( 'hiraste/section-criteria' === $block['blockName'] && self::keep_point_slots( $was[ $i ]['attrs'], $block['attrs'] ) ) {
				$changed = true;
			}
		}
		unset( $block );

		if ( $changed ) {
			$data['post_content'] = wp_slash( serialize_blocks( $new ) );
		}

		return $data;
	}

	/**
	 * Puts a section's hidden-in-the-editor setting (WordPress 6.9+, kept in the block's metadata) back to what the
	 * saved page had, so a save cannot hide a section. The rest of the metadata, such as the link to an editor's
	 * note, is left alone.
	 *
	 * @param array $before The saved section's attributes.
	 * @param array $after  The attributes being saved; changed in place.
	 * @return bool Whether anything was put back.
	 */
	private static function keep_visibility( array $before, array &$after ): bool {
		$was = is_array( $before['metadata'] ?? null ) && array_key_exists( 'blockVisibility', $before['metadata'] ) ? $before['metadata']['blockVisibility'] : null;
		$now = is_array( $after['metadata'] ?? null ) && array_key_exists( 'blockVisibility', $after['metadata'] ) ? $after['metadata']['blockVisibility'] : null;
		if ( $was === $now ) {
			return false;
		}

		if ( null === $was ) {
			unset( $after['metadata']['blockVisibility'] );
			if ( empty( $after['metadata'] ) ) {
				unset( $after['metadata'] );
			}
		} else {
			$after['metadata']                    = is_array( $after['metadata'] ?? null ) ? $after['metadata'] : array();
			$after['metadata']['blockVisibility'] = $was;
		}

		return true;
	}

	/**
	 * Whether a card's link is one the page can print: not empty, and either a relative address or one that starts
	 * with a protocol WordPress allows (so a typo like htps:// is not a link).
	 *
	 * @param string $link The link as typed.
	 * @return bool
	 */
	private static function is_working_link( string $link ): bool {
		$link = trim( $link );
		// No spaces or other blanks: a link with one is a typo, not an address.
		if ( '' === $link || '' === esc_url_raw( $link ) || 1 === preg_match( '/[[:space:]]/u', $link ) ) {
			return false;
		}
		$parts = wp_parse_url( $link );
		if ( ! is_array( $parts ) ) {
			return false;
		}
		if ( ! isset( $parts['scheme'] ) ) {
			return true;
		}
		$scheme = strtolower( (string) $parts['scheme'] );
		if ( ! in_array( $scheme, wp_allowed_protocols(), true ) ) {
			return false;
		}

		// A site name, when there is one, is made of letters, numbers, dots and dashes (or is an IPv6 address in brackets).
		$host = (string) ( $parts['host'] ?? '' );
		if ( '' !== $host && 1 !== preg_match( '/^([\p{L}\p{N}.-]+|\[[0-9a-fA-F:.]+\])$/u', $host ) ) {
			return false;
		}

		// A web address needs a site name (https:// alone goes nowhere); any other kind (mailto:, tel:, webcal://) needs a site name or something after it.
		return in_array( $scheme, array( 'http', 'https', 'ftp', 'ftps', 'sftp' ), true ) ? '' !== $host : '' !== $host . (string) ( $parts['path'] ?? '' );
	}

	/**
	 * Keeps a photo cards section to the cards it had: each card's words, link and picture can change, but a save
	 * cannot add a card, take one away or empty the list.
	 *
	 * @param array $before The saved section's attributes.
	 * @param array $after  The attributes being saved, put right in place.
	 * @return bool Whether they had to be put right.
	 */
	private static function keep_card_slots( array $before, array &$after ): bool {
		$has_saved = array_key_exists( 'cards', $before ) && is_array( $before['cards'] );
		$kept      = $has_saved ? $before['cards'] : array();
		if ( ! $has_saved ) {
			$type = WP_Block_Type_Registry::get_instance()->get_registered( 'hiraste/section-cards' );
			$kept = ( $type && is_array( $type->attributes['cards']['default'] ?? null ) ) ? $type->attributes['cards']['default'] : array();
		}
		$slots = count( $kept );

		$cards = $after['cards'] ?? null;
		$fine  = is_array( $cards ) && count( $cards ) === $slots && array_keys( $cards ) === range( 0, max( 0, $slots - 1 ) ) && count( array_filter( $cards, 'is_array' ) ) === $slots;
		if ( $fine ) {
			// A card with no words or no link would drop out of the page: keep the last good ones.
			$fixed = false;
			foreach ( $cards as $i => $card ) {
				foreach ( array( 'label', 'url' ) as $field ) {
					$value = self::text_value( $card[ $field ] ?? '' );
					$good  = 'url' === $field ? self::is_working_link( $value ) : '' !== trim( $value );
					if ( ! $good ) {
						$cards[ $i ][ $field ] = $kept[ $i ][ $field ] ?? '';
						$fixed                 = true;
					}
				}
			}
			if ( $fixed ) {
				$after['cards'] = $cards;
			}

			return $fixed;
		}
		if ( ! array_key_exists( 'cards', $after ) && ! $has_saved ) {
			return false;
		}

		if ( $has_saved ) {
			$after['cards'] = $before['cards'];
		} else {
			unset( $after['cards'] );
		}

		return true;
	}

	/**
	 * Keeps a three points section to the points it had: each point's words can change, but a save cannot add a
	 * point, take one away or turn the list into anything else.
	 *
	 * @param array $before The saved section's attributes.
	 * @param array $after  The attributes being saved, put right in place.
	 * @return bool Whether they had to be put right.
	 */
	private static function keep_point_slots( array $before, array &$after ): bool {
		$has_saved = array_key_exists( 'items', $before ) && is_array( $before['items'] );
		$kept      = $has_saved ? $before['items'] : array();
		if ( ! $has_saved ) {
			$type = WP_Block_Type_Registry::get_instance()->get_registered( 'hiraste/section-criteria' );
			$kept = ( $type && is_array( $type->attributes['items']['default'] ?? null ) ) ? $type->attributes['items']['default'] : array();
		}
		$slots = count( $kept );

		$items = $after['items'] ?? null;
		$fine  = is_array( $items ) && count( $items ) === $slots && array_keys( $items ) === range( 0, max( 0, $slots - 1 ) ) && count( array_filter( $items, 'is_array' ) ) === $slots;
		if ( $fine ) {
			return false;
		}
		if ( ! array_key_exists( 'items', $after ) && ! $has_saved ) {
			return false;
		}

		if ( $has_saved ) {
			$after['items'] = $before['items'];
		} else {
			unset( $after['items'] );
		}

		return true;
	}

	/**
	 * Gathers references to this plugin's section blocks, at any depth, in the order they appear.
	 *
	 * @param array $blocks   Parsed blocks.
	 * @param array $sections Filled with references to the section blocks.
	 */
	private static function collect_sections( array &$blocks, array &$sections ): void {
		foreach ( $blocks as &$block ) {
			if ( isset( self::LAYOUT_SETTINGS[ (string) ( $block['blockName'] ?? '' ) ] ) ) {
				$block['attrs'] = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
				$sections[]     = &$block;
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				self::collect_sections( $block['innerBlocks'], $sections );
			}
		}
		unset( $block );
	}

	/**
	 * Whether any of these blocks, at any depth, is one of this plugin's sections.
	 *
	 * @param array $blocks Parsed blocks.
	 * @return bool
	 */
	private static function holds_section( array $blocks ): bool {
		foreach ( $blocks as $block ) {
			if ( 0 === strpos( (string) ( $block['blockName'] ?? '' ), 'hiraste/section-' ) ) {
				return true;
			}
			if ( ! empty( $block['innerBlocks'] ) && self::holds_section( $block['innerBlocks'] ) ) {
				return true;
			}
		}

		return false;
	}
	/**
	 * Option that remembers the folder names this plugin has been installed under on this site.
	 */
	const FOLDERS_OPTION = 'sl_esf_plugin_folders';

	/**
	 * A picture address as the page should load it. A path (as the starting layout saves it) is read from this
	 * plugin's images folder. So is a full address an earlier build saved into one of the plugin's own pictures:
	 * whichever domain, plugins folder or plugin folder name it was saved under, it is worked out again here, so
	 * the page follows the plugin wherever it now lives. Any other full address is used as it is.
	 *
	 * @param mixed $value Attribute value.
	 * @return string
	 */
	public static function image_url( $value ): string {
		$url = self::text_value( $value );
		$own = self::bundled_picture( $url );
		if ( '' !== $own ) {
			return SL_ESF_PLUGIN_URL . 'assets/images/' . $own;
		}
		if ( '' === $url || preg_match( '#^(https?:)?//|^/#', $url ) ) {
			return $url;
		}

		return SL_ESF_PLUGIN_URL . 'assets/images/' . ltrim( $url, '/' );
	}

	/**
	 * The path inside the images folder (for example social-responsibility/hero.jpg) when an address points at one
	 * of this plugin's own bundled pictures, in a folder this plugin goes by, on any site or plugins folder;
	 * otherwise an empty string. Somebody else's picture that only shares a filename is never matched: the folder
	 * must be ours and the filename one we ship, exactly.
	 *
	 * @param string $url Saved address.
	 * @return string
	 */
	public static function bundled_picture( string $url ): string {
		if ( ! preg_match( '#^(?:(?:https?:)?//[^/]+)?/(?:[^?\#]*/)?([^/?\#]+)/assets/images/((?:social-responsibility|list-with-us)/[^/?\#]+)$#i', $url, $found ) ) {
			return '';
		}
		// The folder is matched without regard to capitals; the picture's own filename must match exactly.
		if ( ! in_array( strtolower( $found[1] ), self::plugin_folders(), true ) || ! in_array( $found[2], self::BUNDLED_IMAGES, true ) ) {
			return '';
		}

		return $found[2];
	}

	/**
	 * The folder names this plugin goes by: the one it is in now, the one it is released under, and any it has
	 * been in before on this site. A picture in any other plugin's folder is that plugin's, even when its path
	 * and filename match one of ours.
	 *
	 * @return string[]
	 */
	public static function plugin_folders(): array {
		$now  = strtolower( basename( untrailingslashit( SL_ESF_PLUGIN_DIR ) ) );
		$past = get_option( self::FOLDERS_OPTION, array() );
		$past = is_array( $past ) ? array_map( 'strval', $past ) : array();

		return array_values( array_unique( array_merge( array( $now, 'blueworx_hiraste_enhancements' ), $past ) ) );
	}

	/**
	 * Remembers this plugin's folder name, so pages saved under it still find their pictures if it is renamed.
	 */
	public static function remember_folder(): void {
		$now  = strtolower( basename( untrailingslashit( SL_ESF_PLUGIN_DIR ) ) );
		$past = get_option( self::FOLDERS_OPTION, array() );
		$past = is_array( $past ) ? $past : array();
		if ( ! in_array( $now, $past, true ) ) {
			$past[] = $now;
			update_option( self::FOLDERS_OPTION, array_slice( $past, -10 ) );
		}
	}

	/**
	 * Registers the shared assets, then each block and the page layouts.
	 */
	public function register(): void {
		$url = SL_ESF_PLUGIN_URL . 'blocks/';
		$ver = SL_ESF_VERSION;

		self::remember_folder();

		wp_register_style(
			'sl-esf-fonts',
			self::FONTS_URL,
			array(),
			null // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- Deliberately unversioned: Google serves its own cache headers.
		);
		// The one file that defines the theme's named colours, fonts and text sizes. Sections only ever use the names.
		wp_register_style( 'sl-esf-theme-names', SL_ESF_PLUGIN_URL . 'assets/sl-esf-theme-names.css', array(), $ver );
		wp_register_style( 'sl-esf-block-tokens', $url . 'tokens.css', array( 'sl-esf-theme-names' ), $ver );
		wp_register_style( 'sl-esf-block-section', $url . 'section.css', array( 'sl-esf-block-tokens' ), $ver );
		wp_register_script(
			'sl-esf-blocks-editor',
			$url . 'editor.js',
			array( 'wp-blocks', 'wp-block-editor', 'wp-components', 'wp-data', 'wp-element', 'wp-i18n', 'wp-server-side-render' ),
			$ver,
			true
		);
		// Where the plugin's own pictures live, so the editor can show a picture saved as a path.
		wp_add_inline_script(
			'sl-esf-blocks-editor',
			'window.slEsfBlocks = ' . wp_json_encode(
				array(
					'imagesUrl'  => SL_ESF_PLUGIN_URL . 'assets/images/',
					'bundled'    => self::BUNDLED_IMAGES,
					'folders'    => self::plugin_folders(),
				)
			) . ';',
			'before'
		);

		foreach ( self::SECTIONS as $name ) {
			$dir = SL_ESF_PLUGIN_DIR . 'blocks/' . $name;
			if ( is_dir( $dir ) ) {
				register_block_type( $dir );
			}
		}

		$this->register_patterns();
	}

	/**
	 * The whole pages on offer, by key. Each key names its file under blocks/patterns/.
	 *
	 * @return array<string, array{label: string, title: string}>
	 */
	public static function layouts(): array {
		return array(
			'social-responsibility' => array(
				'label' => __( 'Social Responsibility page', 'blueworx-hiraste-enhancements' ),
				'title' => __( 'Social Responsibility', 'blueworx-hiraste-enhancements' ),
			),
			'list-with-us'          => array(
				'label' => __( 'List With Us page', 'blueworx-hiraste-enhancements' ),
				'title' => __( 'List With Us', 'blueworx-hiraste-enhancements' ),
			),
		);
	}

	/**
	 * A layout's sections as saved in a page, or '' for a layout this plugin does not have.
	 *
	 * @param string $key Layout key.
	 * @return string
	 */
	public static function layout_content( string $key ): string {
		if ( ! isset( self::layouts()[ $key ] ) ) {
			return '';
		}
		$file = SL_ESF_PLUGIN_DIR . 'blocks/patterns/' . $key . '.php';

		return is_readable( $file ) ? (string) include $file : '';
	}

	/**
	 * The layout a new page was asked to start from (?hiraste_layout=...), or '' when none was,
	 * or the person cannot make pages.
	 *
	 * @param mixed $post The new post.
	 * @return string
	 */
	private static function requested_layout( $post ): string {
		return $post instanceof WP_Post ? self::requested_layout_for( $post->post_type ) : '';
	}

	/**
	 * The same, for a post of the given type that is about to be made.
	 *
	 * @param string $post_type Post type.
	 * @return string
	 */
	private static function requested_layout_for( string $post_type ): string {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only picks what a new, unsaved page starts with.
		$key = isset( $_GET['hiraste_layout'] ) ? sanitize_key( wp_unslash( $_GET['hiraste_layout'] ) ) : '';
		if ( '' === $key || ! isset( self::layouts()[ $key ] ) ) {
			return '';
		}
		if ( 'page' !== $post_type || ! current_user_can( 'edit_pages' ) ) {
			return '';
		}

		return $key;
	}

	/**
	 * WordPress saves the new page empty and only shows the starting content in the editor, so the lock would
	 * see an empty page and let the first save lay it out any way it likes. A page started from a layout is
	 * therefore saved already holding the layout, and the lock keeps that shape from the first save.
	 *
	 * @param mixed $data    Post data about to be saved.
	 * @param mixed $postarr What was asked to be saved.
	 * @return mixed
	 */
	public function seed_new_page( $data, $postarr = array() ) {
		if ( ! is_array( $data ) || ! empty( $postarr['ID'] ) || 'auto-draft' !== ( $data['post_status'] ?? '' ) ) {
			return $data;
		}

		$key = self::requested_layout_for( (string) ( $data['post_type'] ?? '' ) );
		if ( '' !== $key ) {
			$data['post_content'] = wp_slash( self::layout_content( $key ) );
		}

		return $data;
	}

	/**
	 * Where the page being viewed shows a hero with a title in it, so its main heading is already there. A hero
	 * whose title has been cleared leaves the page to the theme's own title.
	 *
	 * @return bool|string True when the hero heading is on every screen size, false when it is on none, or else the
	 *                     media query of the screen sizes it is on.
	 */
	private static function hero_title_screens() {
		$post = is_singular() ? get_queried_object() : null;

		// A password-protected page shows only the password form until it is unlocked, with no hero, so the theme's title stays.
		if ( ! ( $post instanceof WP_Post ) || post_password_required( $post ) ) {
			return false;
		}

		$hidden_on = self::hero_hidden_on( parse_blocks( self::shown_part( $post ) ) );
		if ( null === $hidden_on ) {
			return false;
		}
		if ( ! $hidden_on ) {
			return true;
		}

		$queries = self::screen_queries( $hidden_on );
		// Screen sizes that cannot be told apart: better the theme's title twice somewhere than no main heading.
		if ( null === $queries ) {
			return false;
		}

		return 1 === count( $queries ) ? 'not ' . $queries[0] : 'not (' . implode( ' or ', $queries ) . ')';
	}

	/**
	 * Whether the hero heading is on every screen size.
	 *
	 * @return bool
	 */
	private static function hero_title_shown(): bool {
		return true === self::hero_title_screens();
	}

	/**
	 * The part of a page that is on show. A page split with Page Breaks shows one part at a time, and WordPress
	 * splits it in its own way (the page break block's comments are dropped, and a break at the very start is
	 * ignored); this does the same, so the part found here is the part the visitor sees.
	 *
	 * @param WP_Post $post The page.
	 * @return string The part's content.
	 */
	private static function shown_part( WP_Post $post ): string {
		// Inside the loop WordPress has already split this page, filters and all: use the part it chose.
		$current = $GLOBALS['post'] ?? null;
		$chosen  = $GLOBALS['pages'] ?? null;
		if ( $current instanceof WP_Post && $current->ID === $post->ID && is_array( $chosen ) && $chosen ) {
			$chosen = array_values( $chosen );

			return (string) $chosen[ max( 1, min( count( $chosen ), (int) ( $GLOBALS['page'] ?? 1 ) ) ) - 1 ];
		}

		$content = (string) $post->post_content;
		$pages   = array( $content );
		if ( false !== strpos( $content, '<!--nextpage-->' ) ) {
			$pages = self::split_pages( $content );
		}

		// Whatever another plugin does to the split, through WordPress's own hook, is what is shown.
		$pages = apply_filters( 'content_pagination', $pages, $post );
		$pages = is_array( $pages ) && $pages ? array_values( $pages ) : array( $content );
		$page  = max( 1, min( count( $pages ), (int) get_query_var( 'page' ) ) );

		return (string) $pages[ $page - 1 ];
	}

	/**
	 * Splits content at its page breaks the way WordPress does.
	 *
	 * @param string $content Content holding at least one page break.
	 * @return string[]
	 */
	private static function split_pages( string $content ): array {
		$content = str_replace( array( "\n<!--nextpage-->\n", "\n<!--nextpage-->", "<!--nextpage-->\n" ), '<!--nextpage-->', $content );
		$content = str_replace( array( '<!-- wp:nextpage -->', '<!-- /wp:nextpage -->' ), '', $content );
		if ( 0 === strpos( $content, '<!--nextpage-->' ) ) {
			$content = substr( $content, 15 );
		}

		return explode( '<!--nextpage-->', $content );
	}

	/**
	 * The screen sizes a hero with a title is hidden on, among these blocks at any depth.
	 *
	 * @param array    $blocks Parsed blocks.
	 * @param string[] $above  Screen sizes the blocks around these are hidden on.
	 * @return string[]|null Screen size names (empty: on every one), or null when no titled hero is drawn at all.
	 */
	private static function hero_hidden_on( array $blocks, array $above = array() ): ?array {
		$found = null;
		foreach ( $blocks as $block ) {
			$hidden = self::block_hidden_on( $block );
			// Not drawn, nor anything inside it.
			if ( null === $hidden ) {
				continue;
			}
			$hidden = array_values( array_unique( array_merge( $above, $hidden ) ) );

			$here = null;
			if ( 'hiraste/section-hero' === ( $block['blockName'] ?? '' ) && '' !== self::text_value( $block['attrs']['title'] ?? '' ) ) {
				$here = $hidden;
			} elseif ( ! empty( $block['innerBlocks'] ) ) {
				$here = self::hero_hidden_on( $block['innerBlocks'], $hidden );
			}

			// With two heroes, a screen size lacks the heading only if both are hidden on it.
			if ( null !== $here ) {
				$found = null === $found ? $here : array_values( array_intersect( $found, $here ) );
			}
		}

		return $found;
	}

	/**
	 * The screen sizes a block is hidden on, as this site draws it. An editor can hide a block everywhere
	 * (WordPress 6.9+, or the Gutenberg plugin) or on some screen sizes (7.0+), and an older WordPress ignores either.
	 * Rather than guess from version numbers, the block's setting is put through the same visibility code
	 * WordPress (or Gutenberg) draws the page with, and the result read back.
	 *
	 * @param array $block Parsed block.
	 * @return string[]|null Screen size names it is hidden on (empty: none), or null when it is not drawn at all.
	 */
	private static function block_hidden_on( array $block ): ?array {
		if ( ! isset( $block['attrs']['metadata']['blockVisibility'] ) ) {
			return array();
		}

		$html = '<div></div>';
		foreach ( array( 'wp_render_block_visibility_support', 'gutenberg_render_block_visibility_support' ) as $support ) {
			if ( function_exists( $support ) && false !== has_filter( 'render_block', $support ) ) {
				$html = (string) call_user_func( $support, $html, $block );
			}
		}
		if ( '' === $html ) {
			return null;
		}

		// Each screen size it is hidden on gets a class, styled by WordPress for that size.
		preg_match_all( '/\bwp-block-hidden-([a-z0-9_-]+)/', $html, $names );

		return array_values( array_unique( $names[1] ) );
	}

	/**
	 * The media queries WordPress hides blocks with on these screen sizes, as its visibility code stored them while
	 * the block was checked. Read back rather than written here, since the sizes differ between versions and themes.
	 *
	 * @param string[] $names Screen size names.
	 * @return string[]|null One query condition per size, such as `(width <= 480px)`, or null if any is missing.
	 */
	private static function screen_queries( array $names ): ?array {
		$queries = array();
		foreach ( array( 'WP_Style_Engine_CSS_Rules_Store_Gutenberg', 'WP_Style_Engine_CSS_Rules_Store' ) as $store_class ) {
			if ( ! class_exists( $store_class ) || ! method_exists( $store_class, 'get_store' ) ) {
				continue;
			}
			$store = $store_class::get_store( 'block-supports' );
			if ( ! is_object( $store ) || ! method_exists( $store, 'get_all_rules' ) ) {
				continue;
			}
			foreach ( $store->get_all_rules() as $rule ) {
				if ( ! is_object( $rule ) || ! method_exists( $rule, 'get_rules_group' ) ) {
					continue;
				}
				if ( preg_match( '/^\.wp-block-hidden-([a-z0-9_-]+)$/', (string) $rule->get_selector(), $name )
					&& in_array( $name[1], $names, true )
					&& preg_match( '/^@media\s*(\([^{}]+\))$/', trim( (string) $rule->get_rules_group() ), $query ) ) {
					$queries[ $name[1] ] = $query[1];
				}
			}
		}

		return count( $queries ) === count( $names ) ? array_values( $queries ) : null;
	}

	/**
	 * Fills a new page with the layout it was started from.
	 *
	 * @param string $content Default content.
	 * @param mixed  $post    The new post.
	 * @return string
	 */
	public function fill_new_page( $content, $post = null ) {
		$key = self::requested_layout( $post );

		return '' === $key ? $content : self::layout_content( $key );
	}

	/**
	 * Titles a new page after the layout it was started from.
	 *
	 * @param string $title Default title.
	 * @param mixed  $post  The new post.
	 * @return string
	 */
	public function title_new_page( $title, $post = null ) {
		$key = self::requested_layout( $post );

		return '' === $key ? $title : self::layouts()[ $key ]['title'];
	}

	/**
	 * Hello Elementor prints the page title above the content. A page whose hero is shown already has
	 * its main heading there, so the theme's title is switched off for it. A hero shown on only some screen sizes
	 * leaves the title in, and the section styles hide it on those sizes.
	 *
	 * @param mixed $show Whether the theme shows the title.
	 * @return mixed
	 */
	public function hide_theme_page_title( $show ) {
		if ( $show && self::hero_title_shown() ) {
			return false;
		}

		return $show;
	}

	/**
	 * A block theme prints the page title as its own heading above the content. A page with a hero
	 * already has its main heading there, so the second one is dropped.
	 *
	 * Only the page's own, unlinked main title is dropped: titles inside a list of posts (a Query Loop) are other
	 * posts' titles, and a linked title is a link rather than the main heading; both stay.
	 *
	 * @param mixed         $html  The title block's markup.
	 * @param mixed         $block The parsed block.
	 * @param WP_Block|null $instance The block being drawn, with the context it was drawn in.
	 * @return mixed
	 */
	public function hide_block_theme_title( $html, $block = null, $instance = null ) {
		// Inside a list of posts every title is a list entry's, this page's own included.
		if ( $this->query_depth > 0 ) {
			return $html;
		}

		// A linked title (a link to this page in a header, say) is a link, not the page's main heading: it stays.
		if ( is_array( $block ) && ! empty( $block['attrs']['isLink'] ) ) {
			return $html;
		}

		// Only this page's own title: a title block showing some other post stays.
		$shown_id = ( $instance instanceof WP_Block && isset( $instance->context['postId'] ) ) ? (int) $instance->context['postId'] : 0;
		if ( $shown_id > 0 && get_queried_object_id() !== $shown_id ) {
			return $html;
		}

		$screens = self::hero_title_screens();
		if ( true === $screens ) {
			return '';
		}

		// A hero on some screen sizes only: the title stays, marked so the section styles hide it where the hero is.
		if ( is_string( $screens ) && is_string( $html ) && '' !== $html ) {
			$tags = new WP_HTML_Tag_Processor( $html );
			if ( $tags->next_tag() ) {
				$tags->add_class( 'hiraste-theme-title' );
				$html = $tags->get_updated_html();
			}
		}

		return $html;
	}

	/**
	 * Notes that a list of posts (a Query Loop) is about to be drawn. WordPress hands the titles inside it a post
	 * but not the list, so the only way to tell them from the page's own title is to know the list is open.
	 *
	 * @param mixed $pre   Whether something already drew the block.
	 * @param mixed $block The parsed block.
	 * @return mixed
	 */
	public function enter_query( $pre, $block = null ) {
		if ( null === $pre && is_array( $block ) && 'core/query' === ( $block['blockName'] ?? '' ) ) {
			++$this->query_depth;
		}

		return $pre;
	}

	/**
	 * Notes that a list of posts has been drawn.
	 *
	 * @param mixed $html The list's markup.
	 * @return mixed
	 */
	public function leave_query( $html ) {
		$this->query_depth = max( 0, $this->query_depth - 1 );

		return $html;
	}

	/**
	 * Offers the whole pages in the editor's pattern inserter.
	 */
	private function register_patterns(): void {
		if ( ! function_exists( 'register_block_pattern' ) ) {
			return;
		}

		register_block_pattern_category(
			'hiraste-pages',
			array( 'label' => __( 'Hirasté pages', 'blueworx-hiraste-enhancements' ) )
		);

		foreach ( self::layouts() as $key => $layout ) {
			$content = self::layout_content( $key );
			if ( '' === $content ) {
				continue;
			}
			register_block_pattern(
				'hiraste/page-' . $key,
				array(
					'title'      => $layout['label'],
					'categories' => array( 'hiraste-pages' ),
					'blockTypes' => array(),
					'content'    => $content,
				)
			);
		}
	}

	/**
	 * A block as saved in a page: its name and attributes, escaped the way core saves them.
	 *
	 * @param string $name       Block name.
	 * @param array  $attributes Attribute values.
	 * @return string
	 */
	public static function block_markup( string $name, array $attributes ): string {
		if ( function_exists( 'serialize_block_attributes' ) ) {
			$json = serialize_block_attributes( $attributes );
		} else {
			$json = preg_replace( '/--/', '\\u002d\\u002d', (string) wp_json_encode( $attributes, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) );
			$json = str_replace( array( '<', '>', '&', '\\"' ), array( '\\u003c', '\\u003e', '\\u0026', '\\u0022' ), (string) $json );
		}

		return '<!-- wp:' . $name . ' ' . $json . ' /-->';
	}

	/**
	 * A text attribute as trimmed text: anything that is not a string or number is empty.
	 *
	 * @param mixed $value Attribute value.
	 * @return string
	 */
	public static function text_value( $value ): string {
		return is_string( $value ) || is_numeric( $value ) ? trim( (string) $value ) : '';
	}

	/**
	 * A list of words: an array of strings, as the editor's list field saves it. Each is trimmed and
	 * blanks are dropped, so an empty list simply draws nothing.
	 *
	 * @param mixed $value List attribute value.
	 * @return string[]
	 */
	public static function text_list( $value ): array {
		if ( ! is_array( $value ) ) {
			return array();
		}

		return array_values(
			array_filter(
				array_map( array( self::class, 'text_value' ), $value ),
				static function ( $text ) {
					return '' !== $text;
				}
			)
		);
	}

	/**
	 * Limits rich-text attributes to inline markup, so a paragraph never holds blocks.
	 *
	 * @param string $html Markup typed into a text field.
	 * @return string
	 */
	public static function inline_html( string $html ): string {
		return wp_kses(
			$html,
			array(
				'em'     => array(),
				'strong' => array(),
				'i'      => array(),
				'b'      => array(),
				'br'     => array(),
				'a'      => array(
					'href'   => true,
					'target' => true,
					'rel'    => true,
				),
			)
		);
	}

	/**
	 * Wrapper attributes for a section: its classes, from core.
	 *
	 * @param string $classes The section's classes.
	 * @return string
	 */
	public static function wrapper( string $classes ): string {
		// Every section is drawn through here, so the fonts load wherever a section is and nowhere else.
		wp_enqueue_style( 'sl-esf-fonts' );

		return get_block_wrapper_attributes( array( 'class' => $classes ) );
	}
}
