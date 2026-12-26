<?php
/**
 * Front-end speed: block styles only where blocks are used, trimmed Google Fonts, the icon font
 * shown with a fallback while it loads, and the homepage hero image (or, on a built-in property page, the first
 * gallery picture) fetched first.
 *
 * Each part can be switched off with its own filter (return false):
 *
 *   sl_esf_load_block_styles_on_demand  block styles only for blocks on the page
 *   sl_esf_trim_google_fonts            one Google Fonts request, only the weights used, display=swap
 *   sl_esf_icon_font_display_swap       font-display: swap on the Themify icon font
 *   sl_esf_preload_hero_image           the hero image preloaded and never lazy-loaded
 *
 * All of it is front end only: nothing here runs in the admin, the editors or their previews.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Performance {

	/**
	 * The Google Fonts families whose weights are cut down, and the weights kept. Keys are lower case.
	 * Any other family (Square Peg, for one) is passed through as the site asked for it.
	 */
	const TRIMMED_FONTS = array(
		'merriweather' => array( 'name' => 'Merriweather', 'weights' => array( 400, 700 ) ),
		'nunito sans'  => array( 'name' => 'Nunito Sans', 'weights' => array( 400, 700 ) ),
	);

	/** The width at and below which Elementor shows its mobile background image, unless the site changed it. */
	const MOBILE_MAX_WIDTH = 767;

	/** Google Fonts tags already dealt with in this request: handle => true (dropped) or the families sent. */
	private $font_handled = array();

	/** The families and weights already sent in a Google Fonts request: media => lower case name => weights. */
	private $font_sent = array();

	/** The hero image addresses for this request, or null before they are looked up. */
	private $hero = null;

	/** The hero picture's other sizes (srcset and sizes), when it is a picture from the media library. */
	private $hero_srcset = array(
		'srcset' => '',
		'sizes'  => '',
	);

	public function __construct() {
		// Late, so they have the last word over a theme or plugin that sets them too.
		add_filter( 'should_load_separate_core_block_assets', array( $this, 'filter_block_assets' ), 9999 );
		add_filter( 'should_load_block_assets_on_demand', array( $this, 'filter_block_assets' ), 9999 );
		add_action( 'wp_enqueue_scripts', array( $this, 'keep_surecart_block_assets' ), 20 );

		add_filter( 'style_loader_tag', array( $this, 'filter_style_tag' ), 20, 4 );

		add_action( 'wp_head', array( $this, 'print_hero_preload' ), 2 );
		add_filter( 'wp_get_loading_optimization_attributes', array( $this, 'filter_hero_loading_attributes' ), 20, 4 );
		add_filter( 'wp_content_img_tag', array( $this, 'filter_hero_img_tag' ), 20 );
		add_filter( 'wp_get_attachment_image_attributes', array( $this, 'filter_hero_attachment_attributes' ), 20 );
	}

	/* ---------------------------------------------------------------------------------------------
	 * Where this runs
	 * ------------------------------------------------------------------------------------------ */

	/**
	 * Whether this is a page a visitor sees: never the admin, the Customizer, or the Elementor editor and preview.
	 */
	private function is_front_view() {
		if ( is_admin() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return false;
		}
		if ( function_exists( 'is_customize_preview' ) && is_customize_preview() ) {
			return false;
		}
		// Elementor's editor preview, and its own template previews.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only reads whether a preview is asked for; nothing is saved.
		if ( isset( $_GET['elementor-preview'] ) || isset( $_GET['elementor_library'] ) ) {
			return false;
		}
		return true;
	}

	/* ---------------------------------------------------------------------------------------------
	 * 1. Block styles only for the blocks on the page
	 * ------------------------------------------------------------------------------------------ */

	/**
	 * Both WordPress filters: load a block's styles only when the block is drawn.
	 *
	 * @param bool $value What WordPress would do without this.
	 * @return bool
	 */
	public function filter_block_assets( $value ) {
		if ( ! $this->is_front_view() ) {
			return $value;
		}
		/**
		 * Whether block styles load only for the blocks on the page. Return false to put WordPress back as it was.
		 *
		 * @param bool $on_demand True by default.
		 */
		if ( ! apply_filters( 'sl_esf_load_block_styles_on_demand', true ) ) {
			return $value;
		}
		return true;
	}

	/**
	 * On a SureCart page (checkout, cart, account, shop, product), load every SureCart block's styles
	 * and scripts as WordPress did before, so those pages look and work as they do now.
	 */
	public function keep_surecart_block_assets() {
		if ( ! $this->is_front_view() ) {
			return;
		}
		// WordPress 6.8 added the on-demand setting; before it, loading separately was the one setting.
		$on_demand = function_exists( 'wp_should_load_block_assets_on_demand' ) ? wp_should_load_block_assets_on_demand() : wp_should_load_separate_core_block_assets();
		if ( ! $on_demand ) {
			return;
		}
		if ( ! apply_filters( 'sl_esf_load_block_styles_on_demand', true ) || ! $this->is_surecart_page() ) {
			return;
		}

		foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $name => $block_type ) {
			if ( 0 !== strpos( $name, 'surecart/' ) ) {
				continue;
			}
			foreach ( (array) $block_type->style_handles as $handle ) {
				wp_enqueue_style( $handle );
			}
			foreach ( (array) $block_type->script_handles as $handle ) {
				wp_enqueue_script( $handle );
			}
		}
	}

	/**
	 * Whether this page is one of SureCart's own: its product, collection and upsell pages, and the pages
	 * set up as the shop, checkout, cart, account or order confirmation, or built around the checkout form.
	 */
	private function is_surecart_page() {
		$found = false;

		if ( is_singular() ) {
			$post = get_queried_object();
			if ( $post instanceof WP_Post ) {
				$found = 0 === strpos( $post->post_type, 'sc_' ) || $this->page_is_surecart_page( $post );
			}
		} elseif ( is_post_type_archive() ) {
			$types = (array) get_query_var( 'post_type' );
			foreach ( $types as $type ) {
				if ( is_string( $type ) && 0 === strpos( $type, 'sc_' ) ) {
					$found = true;
				}
			}
		} elseif ( is_tax() ) {
			$term  = get_queried_object();
			$found = $term instanceof WP_Term && 0 === strpos( $term->taxonomy, 'sc_' );
		}

		/**
		 * Whether this page keeps all of SureCart's block styles.
		 *
		 * @param bool $found True on SureCart's own pages.
		 */
		return (bool) apply_filters( 'sl_esf_is_surecart_page', $found );
	}

	private function page_is_surecart_page( WP_Post $post ) {
		foreach ( array( 'shop', 'checkout', 'cart', 'dashboard', 'order-confirmation' ) as $key ) {
			if ( (int) get_option( 'surecart_' . $key . '_page_id', 0 ) === (int) $post->ID ) {
				return true;
			}
		}
		// A page built around one of these, wherever it was made.
		$seen = array();
		return $this->content_has_surecart_page_block( $post->post_content, $seen );
	}

	/**
	 * Whether content holds the checkout form (a block or the [sc_form] shortcode, but not one shown as an
	 * example with [[sc_form]]), the shop list, the account page or the cart, also inside a synced pattern.
	 *
	 * @param string $content The content.
	 * @param array  $seen    The synced patterns already looked at (pattern ID => true), shared by every branch of the scan so none is read twice.
	 */
	private function content_has_surecart_page_block( $content, array &$seen ) {
		if ( preg_match( '#<!-- wp:surecart/(?:form|checkout-form|product-list|customer-dashboard|dashboard-page|cart)(?=[\s/]|-->)#', $content ) ) {
			return true;
		}

		if ( false !== strpos( $content, 'sc_form' ) && preg_match_all( '/' . get_shortcode_regex( array( 'sc_form' ) ) . '/', $content, $found, PREG_SET_ORDER ) ) {
			foreach ( $found as $shortcode ) {
				// "[[sc_form]]" is the way to show the shortcode itself.
				if ( '[' !== $shortcode[1] || ']' !== $shortcode[6] ) {
					return true;
				}
			}
		}

		// A synced pattern keeps its blocks in its own post; the page holds only a reference to it.
		if ( false !== strpos( $content, 'wp:block' ) || false !== strpos( $content, 'wp:core/block' ) ) {
			$refs = array();
			$this->collect_pattern_refs( parse_blocks( $content ), $refs );
			foreach ( array_unique( $refs ) as $ref ) {
				if ( isset( $seen[ $ref ] ) ) {
					continue;
				}
				$seen[ $ref ] = true;
				$pattern      = get_post( $ref );
				// WordPress shows a pattern only when it is published and has no password (empty() as it checks, so "0" is none).
				if ( $pattern instanceof WP_Post && 'wp_block' === $pattern->post_type && 'publish' === $pattern->post_status && empty( $pattern->post_password )
					&& $this->content_has_surecart_page_block( $pattern->post_content, $seen ) ) {
					return true;
				}
			}
		}

		return false;
	}

	/** The IDs of the synced patterns used in some blocks, at any depth. */
	private function collect_pattern_refs( array $blocks, array &$refs ) {
		foreach ( $blocks as $block ) {
			// The parser names both wp:block and wp:core/block "core/block". A reference must be a whole number, which WordPress also takes in quotes or as 101.0.
			if ( 'core/block' === ( $block['blockName'] ?? '' ) && ! empty( $block['attrs']['ref'] ) && rest_is_integer( $block['attrs']['ref'] ) ) {
				$refs[] = (int) $block['attrs']['ref'];
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$this->collect_pattern_refs( $block['innerBlocks'], $refs );
			}
		}
	}

	/* ---------------------------------------------------------------------------------------------
	 * 2 and 3. Google Fonts, and the icon font's font-display
	 * ------------------------------------------------------------------------------------------ */

	/**
	 * Each stylesheet tag as WordPress prints it.
	 *
	 * @param string $tag    The link tag.
	 * @param string $handle The stylesheet's handle.
	 * @param string $href   Its address.
	 * @param string $media  Its media.
	 * @return string
	 */
	public function filter_style_tag( $tag, $handle, $href, $media = 'all' ) {
		if ( ! $this->is_front_view() || ! is_string( $href ) || '' === $href ) {
			return $tag;
		}

		$host = wp_parse_url( html_entity_decode( $href ), PHP_URL_HOST );
		if ( 'fonts.googleapis.com' === $host ) {
			return $this->trim_google_fonts( $tag, $handle, $media );
		}

		if ( 1 === preg_match( '#/themify[^/]*\.css(?:\?|$)#i', $href ) ) {
			return $this->icon_font_swap( $tag, $handle, $href, $media );
		}

		return $tag;
	}

	/**
	 * One Google Fonts request with only the weights used and display=swap, in place of the several the
	 * theme and Elementor each make.
	 */
	private function trim_google_fonts( $tag, $handle, $media = 'all' ) {
		$media = $media ? (string) $media : 'all';
		/**
		 * Whether Google Fonts requests are cut down to one request with only the weights used.
		 *
		 * @param bool $trim True by default.
		 */
		if ( ! apply_filters( 'sl_esf_trim_google_fonts', true ) ) {
			return $tag;
		}

		if ( isset( $this->font_handled[ $handle ] ) ) {
			return true === $this->font_handled[ $handle ] ? '' : $tag;
		}

		// Every Google Fonts stylesheet still to print in this batch (this one included), for the same media:
		// one for print and one for screen are not the same request.
		$styles  = wp_styles();
		$handles = array();
		foreach ( array_merge( array( $handle ), (array) $styles->to_do ) as $pending ) {
			$src = isset( $styles->registered[ $pending ] ) ? $styles->registered[ $pending ]->src : '';
			$args = isset( $styles->registered[ $pending ] ) && $styles->registered[ $pending ]->args ? (string) $styles->registered[ $pending ]->args : 'all';
			if ( is_string( $src ) && 'fonts.googleapis.com' === wp_parse_url( html_entity_decode( $src ), PHP_URL_HOST ) && ( $pending === $handle || $args === $media ) ) {
				$handles[ $pending ] = $src;
			}
		}

		$families = array();
		$trimmed  = false;
		$clash    = false;
		foreach ( $handles as $src ) {
			foreach ( $this->parse_google_families( $src ) as $key => $family ) {
				$trimmed = $trimmed || isset( self::TRIMMED_FONTS[ $key ] );
				if ( ! isset( $families[ $key ] ) ) {
					$families[ $key ] = $family;
				} elseif ( ! isset( self::TRIMMED_FONTS[ $key ] ) && $families[ $key ]['spec'] !== $family['spec'] ) {
					$clash = true;
				} elseif ( ! isset( self::TRIMMED_FONTS[ $key ] ) ) {
					// The same family asked for twice in the old form (Roboto 400, then Roboto 700): keep both.
					// A request with no weight at all means the regular one, 400.
					$had   = $families[ $key ]['pairs'] ? $families[ $key ]['pairs'] : array( '0,400' );
					$added = $family['pairs'] ? $family['pairs'] : array( '0,400' );
					$pairs = array_unique( array_merge( $had, $added ) );
					sort( $pairs );
					$families[ $key ]['pairs'] = $pairs;
				}
			}
		}

		// Nothing here to trim, or two asks for one other family that cannot be joined: leave the requests as they are.
		if ( ! $trimmed || $clash ) {
			foreach ( array_keys( $handles ) as $pending ) {
				$this->font_handled[ $pending ] = false;
			}
			return $tag;
		}

		// A request already sent that holds all of this one: nothing more to ask for.
		$new = false;
		foreach ( $families as $key => $family ) {
			if ( ! isset( $this->font_sent[ $media ][ $key ] ) || array_diff( $this->weights_of( $key, $family ), $this->font_sent[ $media ][ $key ] ) ) {
				$new = true;
			}
		}
		foreach ( array_keys( $handles ) as $pending ) {
			$this->font_handled[ $pending ] = true;
		}
		if ( ! $new ) {
			return '';
		}
		// This tag stands for them all; the others in the batch print nothing.
		$this->font_handled[ $handle ] = false;

		foreach ( $families as $key => $family ) {
			$this->font_sent[ $media ][ $key ] = $this->weights_of( $key, $family );
		}

		$url = $this->build_google_fonts_url( $families );
		return preg_replace_callback(
			'/\shref=(["\']).*?\1/s',
			static function () use ( $url ) {
				return ' href="' . esc_url( $url ) . '"';
			},
			$tag,
			1
		);
	}

	/**
	 * The families in a Google Fonts address (the old css or the newer css2 form), by lower case name.
	 *
	 * @param string $src The address.
	 * @return array<string, array{name: string, spec: string, pairs: string[]}>
	 */
	private function parse_google_families( $src ) {
		$query = (string) wp_parse_url( html_entity_decode( $src ), PHP_URL_QUERY );
		$out   = array();

		foreach ( explode( '&', $query ) as $pair ) {
			if ( 0 !== strpos( $pair, 'family=' ) ) {
				continue;
			}
			// The old form joins several families with "|"; the new one repeats family=.
			$value = rawurldecode( str_replace( '+', ' ', substr( $pair, 7 ) ) );
			foreach ( explode( '|', $value ) as $one ) {
				if ( '' === $one ) {
					continue;
				}
				$name = trim( strtok( $one, ':' ) );
				$spec = false === strpos( $one, ':' ) ? '' : substr( $one, strpos( $one, ':' ) + 1 );
				if ( '' === $name ) {
					continue;
				}
				$is_css2 = false !== strpos( $spec, '@' );
				$out[ strtolower( $name ) ] = array(
					'name'  => $name,
					'spec'  => $is_css2 ? $spec : '',
					'pairs' => $is_css2 ? array() : $this->legacy_pairs( $spec ),
				);
			}
		}
		return $out;
	}

	/**
	 * The styles in an old-form spec such as "400,700italic", as "italic,weight" pairs, sorted.
	 *
	 * @return string[]
	 */
	private function legacy_pairs( $spec ) {
		$pairs = array();
		foreach ( explode( ',', $spec ) as $part ) {
			$weight = (int) $part;
			if ( $weight >= 100 && $weight <= 900 ) {
				$pairs[ ( false !== strpos( $part, 'italic' ) ? '1,' : '0,' ) . $weight ] = true;
			}
		}
		$pairs = array_keys( $pairs );
		sort( $pairs );
		return $pairs;
	}

	/**
	 * The weights a family will be sent with: the kept ones for a trimmed family, else a stand-in for its own spec.
	 *
	 * @return string[]
	 */
	private function weights_of( $key, array $family ) {
		if ( isset( self::TRIMMED_FONTS[ $key ] ) ) {
			return array_map( 'strval', self::TRIMMED_FONTS[ $key ]['weights'] );
		}
		return array( $this->family_spec( $family ) );
	}

	/** A family's spec in the css2 form, such as "wght@400;700", or "" for the default. */
	private function family_spec( array $family ) {
		if ( '' !== $family['spec'] ) {
			return $family['spec'];
		}
		if ( empty( $family['pairs'] ) ) {
			return '';
		}
		if ( false !== strpos( implode( ';', $family['pairs'] ), '1,' ) ) {
			return 'ital,wght@' . implode( ';', $family['pairs'] );
		}
		return 'wght@' . implode( ';', array_map( static function ( $pair ) {
			return substr( $pair, 2 );
		}, $family['pairs'] ) );
	}

	/** The one Google Fonts address for these families, in the alphabetical order the service asks for. */
	private function build_google_fonts_url( array $families ) {
		uasort(
			$families,
			static function ( $a, $b ) {
				return strcasecmp( $a['name'], $b['name'] );
			}
		);

		$parts = array();
		foreach ( $families as $key => $family ) {
			if ( isset( self::TRIMMED_FONTS[ $key ] ) ) {
				$spec = 'wght@' . implode( ';', self::TRIMMED_FONTS[ $key ]['weights'] );
				$name = self::TRIMMED_FONTS[ $key ]['name'];
			} else {
				$spec = $this->family_spec( $family );
				$name = $family['name'];
			}
			$parts[] = 'family=' . str_replace( ' ', '+', $name ) . ( '' === $spec ? '' : ':' . $spec );
		}

		return 'https://fonts.googleapis.com/css2?' . implode( '&', $parts ) . '&display=swap';
	}

	/**
	 * The icon font's stylesheet with font-display: swap on its fonts, printed in place of the file so the
	 * font's address stays right. If the file cannot be read here, it is left alone.
	 */
	private function icon_font_swap( $tag, $handle, $href, $media ) {
		/**
		 * Whether the Themify icon font is shown with a fallback while it loads (font-display: swap).
		 *
		 * @param bool $swap True by default.
		 */
		if ( ! apply_filters( 'sl_esf_icon_font_display_swap', true ) ) {
			return $tag;
		}

		$path = $this->url_to_path( $href );
		if ( '' === $path || ! is_readable( $path ) || filesize( $path ) > 200000 ) {
			return $tag;
		}
		$css = file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- A local stylesheet of this site.
		if ( false === $css || 1 !== preg_match( '/@font-face/i', $css ) ) {
			return $tag;
		}

		$changed = false;
		$css     = preg_replace_callback(
			'/@font-face\s*\{[^}]*\}/i',
			static function ( $match ) use ( &$changed ) {
				if ( false !== stripos( $match[0], 'font-display' ) ) {
					return $match[0];
				}
				$changed = true;
				return substr( $match[0], 0, -1 ) . ';font-display:swap}';
			},
			$css
		);
		if ( ! $changed ) {
			return $tag;
		}

		// The file's own relative font addresses, made whole, as they no longer sit next to it.
		$base = trailingslashit( dirname( strtok( $href, '?' ) ) );
		$css  = preg_replace_callback(
			'/url\(\s*([\'"]?)(?!data:|https?:|\/|#)([^\'")]+)\1\s*\)/i',
			static function ( $match ) use ( $base ) {
				return 'url("' . esc_url_raw( $base . $match[2] ) . '")';
			},
			$css
		);

		$media = $media ? $media : 'all';
		return sprintf(
			"<style id='%s-css' media='%s'>\n%s\n</style>\n",
			esc_attr( $handle ),
			esc_attr( $media ),
			// A stylesheet from this site's own files: only the closing style tag could break out of it.
			str_ireplace( '</style', '<\/style', $css )
		);
	}

	/** The file on this site that an address points to, or "" when it is not one of this site's own files. */
	private function url_to_path( $url ) {
		$url    = strtok( html_entity_decode( $url ), '?' );
		$map    = array(
			content_url() => WP_CONTENT_DIR,
			site_url()    => untrailingslashit( ABSPATH ),
		);
		$strip  = static function ( $value ) {
			return preg_replace( '#^(?:https?:)?//#', '', $value );
		};
		$target = $strip( $url );

		foreach ( $map as $base_url => $base_path ) {
			$base_url = $strip( untrailingslashit( $base_url ) );
			if ( 0 !== strpos( $target, $base_url . '/' ) ) {
				continue;
			}
			$file = realpath( $base_path . substr( $target, strlen( $base_url ) ) );
			$root = realpath( $base_path );
			if ( false !== $file && false !== $root && 0 === strpos( $file, $root . DIRECTORY_SEPARATOR ) ) {
				return $file;
			}
		}
		return '';
	}

	/* ---------------------------------------------------------------------------------------------
	 * 4. The homepage hero image
	 * ------------------------------------------------------------------------------------------ */

	/**
	 * The hero image addresses on the front page, or on a property page the plugin draws: array( 'desktop' => url,
	 * 'mobile' => url ), either may be "".
	 */
	private function get_hero_images() {
		$none = array(
			'desktop' => '',
			'mobile'  => '',
		);
		// Asked before the page's query has run, so not yet knowable and not kept.
		if ( ! did_action( 'wp' ) ) {
			return $none;
		}
		if ( null !== $this->hero ) {
			return $this->hero;
		}
		$this->hero = $none;

		if ( ! $this->is_front_view() ) {
			return $this->hero;
		}
		$property = $this->built_in_property_page();
		if ( ! $property && ! is_front_page() ) {
			return $this->hero;
		}
		/**
		 * Whether the hero image (the front page's, or a built-in property page's first gallery picture) is preloaded with
		 * high priority and kept out of lazy loading.
		 *
		 * @param bool $preload True by default.
		 */
		if ( ! apply_filters( 'sl_esf_preload_hero_image', true ) ) {
			return $this->hero;
		}

		if ( $property ) {
			$post_id = $property;
			$images  = $this->find_property_hero( $property );
		} else {
			$post_id = is_singular() ? (int) get_queried_object_id() : (int) get_option( 'page_on_front' );
			$images  = $post_id ? $this->find_hero_images( $post_id ) : $this->hero;
		}
		$found = $images;

		/**
		 * The hero image addresses of the front page or property page, to set or correct by hand.
		 *
		 * @param array $images  array( 'desktop' => url, 'mobile' => url ), as found.
		 * @param int   $post_id The front page's or property's ID, or 0.
		 */
		$images = apply_filters( 'sl_esf_hero_images', $images, $post_id );
		if ( is_array( $images ) ) {
			foreach ( array( 'desktop', 'mobile' ) as $key ) {
				$this->hero[ $key ] = isset( $images[ $key ] ) && is_string( $images[ $key ] ) ? esc_url_raw( $images[ $key ] ) : '';
			}
		}
		// Other sizes of a picture the filter replaced are not that picture's.
		if ( $images !== $found ) {
			$this->hero_srcset = array(
				'srcset' => '',
				'sizes'  => '',
			);
		}
		return $this->hero;
	}

	/**
	 * The property whose page the plugin draws for this request (its "Property pages" switch is on), or 0.
	 */
	private function built_in_property_page() {
		if ( ! class_exists( 'SL_ESF_Property_Templates' ) || 'single' !== SL_ESF_Property_Templates::request_kind() || ! SL_ESF_Property_Templates::built_in_page_wanted() ) {
			return 0;
		}
		return (int) get_queried_object_id();
	}

	/** The hero of a built-in property page: the first picture its gallery shows, at the size the page draws it. */
	private function find_property_hero( $property_id ) {
		$found = array(
			'desktop' => '',
			'mobile'  => '',
		);
		$ids   = SL_ESF_Property_Templates::gallery_ids( $property_id );
		$size  = SL_ESF_Property_Templates::GALLERY_SIZE;
		$image = $ids ? wp_get_attachment_image_src( $ids[0], $size ) : false;
		if ( ! $image ) {
			return $found;
		}

		$found['desktop'] = esc_url_raw( $image[0] );
		$srcset           = (string) wp_get_attachment_image_srcset( $ids[0], $size );
		if ( '' !== $srcset ) {
			$this->hero_srcset = array(
				'srcset' => $srcset,
				'sizes'  => (string) wp_get_attachment_image_sizes( $ids[0], $size ),
			);
		}
		return $found;
	}

	/** Find the hero image of a page: the first photo of its first block (our hero) or first Elementor section. */
	private function find_hero_images( $post_id ) {
		$found = array(
			'desktop' => '',
			'mobile'  => '',
		);
		$post  = get_post( $post_id );
		if ( ! $post instanceof WP_Post ) {
			return $found;
		}

		// A page made from our own hero section block.
		if ( false !== strpos( $post->post_content, '<!-- wp:hiraste/section-hero' ) ) {
			foreach ( parse_blocks( $post->post_content ) as $block ) {
				if ( empty( $block['blockName'] ) ) {
					continue;
				}
				if ( 'hiraste/section-hero' === $block['blockName'] && ! empty( $block['attrs']['imageUrl'] ) ) {
					// The address the block itself prints, so the preload fetches the very same file.
					$found['desktop'] = esc_url_raw( SL_ESF_Blocks::image_url( $block['attrs']['imageUrl'] ) );
				}
				break;
			}
			if ( '' !== $found['desktop'] ) {
				return $found;
			}
		}

		$raw = get_post_meta( $post_id, '_elementor_data', true );
		if ( ! is_string( $raw ) || '' === $raw ) {
			return $found;
		}

		// The page's data can be large: keep what was found until the page is saved again.
		$cache_key = 'sl_esf_hero_' . $post_id . '_' . md5( $post->post_modified_gmt . strlen( $raw ) );
		$cached    = get_transient( $cache_key );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$data = json_decode( $raw, true );
		if ( is_array( $data ) && ! empty( $data[0] ) && is_array( $data[0] ) ) {
			$found = $this->hero_in_element( $data[0] );
		}
		set_transient( $cache_key, $found, DAY_IN_SECONDS );

		return $found;
	}

	/** The first background image in an Elementor element and its children, depth first. */
	private function hero_in_element( array $element ) {
		$settings = isset( $element['settings'] ) && is_array( $element['settings'] ) ? $element['settings'] : array();
		$desktop  = isset( $settings['background_image']['url'] ) ? (string) $settings['background_image']['url'] : '';

		if ( '' !== $desktop ) {
			$mobile = isset( $settings['background_image_mobile']['url'] ) ? (string) $settings['background_image_mobile']['url'] : '';
			return array(
				'desktop' => esc_url_raw( $desktop ),
				'mobile'  => esc_url_raw( $mobile ),
			);
		}

		foreach ( isset( $element['elements'] ) && is_array( $element['elements'] ) ? $element['elements'] : array() as $child ) {
			if ( is_array( $child ) ) {
				$found = $this->hero_in_element( $child );
				if ( '' !== $found['desktop'] ) {
					return $found;
				}
			}
		}

		return array(
			'desktop' => '',
			'mobile'  => '',
		);
	}

	/** Preload the hero image at the very top of the page, so it is found before any stylesheet. */
	public function print_hero_preload() {
		$hero = $this->get_hero_images();
		if ( '' === $hero['desktop'] ) {
			return;
		}

		$has_mobile = '' !== $hero['mobile'] && $hero['mobile'] !== $hero['desktop'];
		$mobile_max = $this->mobile_max_width();
		$links      = array(
			array(
				'href'  => $hero['desktop'],
				'media' => $has_mobile ? '(min-width: ' . ( $mobile_max + 1 ) . 'px)' : '',
			),
		);
		if ( $has_mobile ) {
			$links[] = array(
				'href'  => $hero['mobile'],
				'media' => '(max-width: ' . $mobile_max . 'px)',
			);
		}

		// A picture with other sizes: the browser picks the same one for the preload as for the picture itself.
		$srcset = '';
		if ( ! $has_mobile && '' !== $this->hero_srcset['srcset'] ) {
			$srcset = ' imagesrcset="' . esc_attr( $this->hero_srcset['srcset'] ) . '"';
			if ( '' !== $this->hero_srcset['sizes'] ) {
				$srcset .= ' imagesizes="' . esc_attr( $this->hero_srcset['sizes'] ) . '"';
			}
		}

		foreach ( $links as $link ) {
			printf(
				"<link rel=\"preload\" as=\"image\" href=\"%s\" fetchpriority=\"high\"%s%s>\n",
				esc_url( $link['href'] ),
				$srcset, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped above.
				'' === $link['media'] ? '' : ' media="' . esc_attr( $link['media'] ) . '"'
			);
		}
	}

	/** The widest screen Elementor counts as mobile on this site (its breakpoint can be changed in its settings). */
	private function mobile_max_width() {
		$width = self::MOBILE_MAX_WIDTH;
		if ( class_exists( '\Elementor\Plugin' ) && ! empty( \Elementor\Plugin::$instance->breakpoints ) && method_exists( \Elementor\Plugin::$instance->breakpoints, 'get_active_breakpoints' ) ) {
			$active = \Elementor\Plugin::$instance->breakpoints->get_active_breakpoints();
			if ( isset( $active['mobile'] ) && is_object( $active['mobile'] ) && method_exists( $active['mobile'], 'get_value' ) && (int) $active['mobile']->get_value() > 0 ) {
				$width = (int) $active['mobile']->get_value();
			}
		}
		return $width;
	}

	/** Whether an image address is the hero image, ignoring size suffixes, queries and http or https. */
	private function is_hero_src( $src ) {
		if ( ! is_string( $src ) || '' === $src ) {
			return false;
		}
		$hero = $this->get_hero_images();
		if ( '' === $hero['desktop'] && '' === $hero['mobile'] ) {
			return false;
		}
		$wanted = $this->normalise_image_url( $src );
		foreach ( $hero as $url ) {
			if ( '' !== $url && $this->normalise_image_url( $url ) === $wanted ) {
				return true;
			}
		}
		return false;
	}

	private function normalise_image_url( $url ) {
		$url = strtolower( (string) strtok( html_entity_decode( $url ), '?#' ) );
		$url = preg_replace( '#^(?:https?:)?//#', '', $url );
		return preg_replace( '/-\d+x\d+(\.[a-z0-9]+)$/', '$1', $url );
	}

	/** WordPress's own loading choice for an image: the hero is never lazy and is fetched first. */
	public function filter_hero_loading_attributes( $attrs, $tag_name = '', $attr = array(), $context = '' ) {
		if ( 'img' === $tag_name && is_array( $attr ) && isset( $attr['src'] ) && $this->is_hero_src( $attr['src'] ) ) {
			unset( $attrs['loading'] );
			$attrs['fetchpriority'] = 'high';
		}
		return $attrs;
	}

	/** An image in the page's content. */
	public function filter_hero_img_tag( $html ) {
		if ( ! is_string( $html ) || ! preg_match( '/\ssrc=(["\'])(.*?)\1/', $html, $src ) || ! $this->is_hero_src( $src[2] ) ) {
			return $html;
		}
		$html = preg_replace( '/\sloading=(["\'])lazy\1/', '', $html );
		$html = preg_replace( '/\sfetchpriority=(["\']).*?\1/', '', $html );
		return preg_replace( '/<img\b/', '<img fetchpriority="high"', $html, 1 );
	}

	/** An image printed from the media library. */
	public function filter_hero_attachment_attributes( $attr ) {
		if ( is_array( $attr ) && isset( $attr['src'] ) && $this->is_hero_src( $attr['src'] ) ) {
			unset( $attr['loading'] );
			$attr['fetchpriority'] = 'high';
		}
		return $attr;
	}
}
