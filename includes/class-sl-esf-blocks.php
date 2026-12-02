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
	const SECTIONS = array( 'section-hero', 'section-intro', 'section-photo', 'section-feature', 'section-cards' );

	/**
	 * Where the brand typefaces come from (Google Fonts; there are no local font files).
	 *
	 * @var string
	 */
	const FONTS_URL = 'https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Nunito+Sans:wght@400;700&family=Square+Peg&display=swap';

	/**
	 * Hooks registration.
	 */
	public function __construct() {
		add_action( 'init', array( $this, 'register' ) );
		add_filter( 'default_content', array( $this, 'fill_new_page' ), 10, 2 );
		add_filter( 'default_title', array( $this, 'title_new_page' ), 10, 2 );
		add_filter( 'hello_elementor_page_title', array( $this, 'hide_theme_page_title' ) );
		add_filter( 'render_block_core/post-title', array( $this, 'hide_block_theme_title' ) );
		add_filter( 'blueworx_page_lock_new_pages', array( $this, 'lock_layout_pages_only' ), 10, 2 );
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

		return '' !== self::requested_layout( $post ) || false !== strpos( (string) $post->post_content, '<!-- wp:hiraste/section-' );
	}

	/**
	 * A picture address as the page should load it: a full or site address is used as it is, and a path
	 * (as the starting layout saves) is read from this plugin's images folder, so the page follows the
	 * plugin wherever the site lives.
	 *
	 * @param mixed $value Attribute value.
	 * @return string
	 */
	public static function image_url( $value ): string {
		$url = self::text_value( $value );
		if ( '' === $url || preg_match( '#^(https?:)?//|^/#', $url ) ) {
			return $url;
		}

		return SL_ESF_PLUGIN_URL . 'assets/images/' . ltrim( $url, '/' );
	}

	/**
	 * Registers the shared assets, then each block and the page layouts.
	 */
	public function register(): void {
		$url = SL_ESF_PLUGIN_URL . 'blocks/';
		$ver = SL_ESF_VERSION;

		wp_register_style(
			'sl-esf-fonts',
			self::FONTS_URL,
			array(),
			null // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- Deliberately unversioned: Google serves its own cache headers.
		);
		// The one file that defines the theme's named colours, fonts and text sizes. Sections only ever use the names.
		wp_register_style( 'sl-esf-theme-names', SL_ESF_PLUGIN_URL . 'assets/sl-esf-theme-names.css', array( 'sl-esf-fonts' ), $ver );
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
			'window.slEsfBlocks = ' . wp_json_encode( array( 'imagesUrl' => SL_ESF_PLUGIN_URL . 'assets/images/' ) ) . ';',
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
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Only picks what a new, unsaved page starts with.
		$key = isset( $_GET['hiraste_layout'] ) ? sanitize_key( wp_unslash( $_GET['hiraste_layout'] ) ) : '';
		if ( '' === $key || ! isset( self::layouts()[ $key ] ) ) {
			return '';
		}
		if ( ! ( $post instanceof WP_Post ) || 'page' !== $post->post_type || ! current_user_can( 'edit_pages' ) ) {
			return '';
		}

		return $key;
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
	 * its main heading there, so the theme's title is switched off for it.
	 *
	 * @param mixed $show Whether the theme shows the title.
	 * @return mixed
	 */
	public function hide_theme_page_title( $show ) {
		if ( $show && is_singular() && has_block( 'hiraste/section-hero' ) ) {
			return false;
		}

		return $show;
	}

	/**
	 * A block theme prints the page title as its own heading above the content. A page with a hero
	 * already has its main heading there, so the second one is dropped.
	 *
	 * @param mixed $html The title block's markup.
	 * @return mixed
	 */
	public function hide_block_theme_title( $html ) {
		if ( is_singular() && has_block( 'hiraste/section-hero' ) ) {
			return '';
		}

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
		return get_block_wrapper_attributes( array( 'class' => $classes ) );
	}
}
