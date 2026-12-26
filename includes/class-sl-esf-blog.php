<?php
/**
 * The blog, its category, tag, author and date pages, and each post, in the live site's look.
 *
 * The Enhance theme draws these pages. This adds the Hirasté look on top, on those pages only:
 * - assets/sl-esf-blog.css: the photo banner with the title over it, the three-column masonry of cards, the card
 *   and by-line styles, the small square page numbers, and the post's banner made from its own picture;
 * - assets/sl-esf-blog.js: lays the cards out as masonry (each keeps its picture's height), as live does;
 * - the Blog page's featured image as the list banner (live uses the same picture on the blog and its archives);
 * - a marker that tells the site CSS the page opens with a photo, so the header sits see-through over it;
 * - "Category: " in front of a category page's name, as live shows it (the theme takes it off);
 * - read time counted as live counts it: whole minutes at 200 words a minute, rounded down, at least one.
 *
 * @package BlueWorx_Hiraste
 */

defined( 'ABSPATH' ) || exit;

final class SL_ESF_Blog {

	/** Words read in a minute. */
	const WORDS_PER_MINUTE = 200;

	public function __construct() {
		add_action( 'wp_enqueue_scripts', array( $this, 'enqueue_assets' ), 20 );
		add_filter( 'body_class', array( $this, 'body_class' ) );
		add_action( 'wp_body_open', array( $this, 'photo_marker' ), 1 );
		add_action( 'after_setup_theme', array( $this, 'keep_archive_prefix' ), 20 );
		add_filter( 'blueworx_blog_read_minutes', array( __CLASS__, 'filter_read_minutes' ), 10, 2 );
	}

	/**
	 * Whether this page is the blog, one of its archives, or a post.
	 *
	 * Searches are left out: the site's search lists properties.
	 *
	 * @return bool
	 */
	public static function is_blog_page() {
		if ( is_search() ) {
			return false;
		}
		return is_home() || is_category() || is_tag() || is_author() || is_date() || is_singular( 'post' );
	}

	/**
	 * The picture at the top of a list: the Blog page's featured image, or ''.
	 *
	 * @return string
	 */
	public static function banner_url() {
		$page = (int) get_option( 'page_for_posts', 0 );
		if ( ! $page ) {
			return '';
		}
		$url = get_the_post_thumbnail_url( $page, 'full' );
		return $url ? (string) $url : '';
	}

	/**
	 * Whether the page opens with a photo: a list with the Blog page's picture, or a post with its own.
	 *
	 * @return bool
	 */
	public static function opens_with_photo() {
		if ( ! self::is_blog_page() ) {
			return false;
		}
		if ( is_singular( 'post' ) ) {
			return has_post_thumbnail( get_queried_object_id() );
		}
		return '' !== self::banner_url();
	}

	/**
	 * @param string[] $classes Body classes.
	 * @return string[]
	 */
	public function body_class( $classes ) {
		if ( self::is_blog_page() ) {
			$classes[] = 'sl-esf-blog';
		}
		return $classes;
	}

	/**
	 * The site CSS lets the header sit see-through over a photo when the page carries an hr-over-photo element
	 * (see docs/site-build/site.css, HEADER). The theme's blog markup has no place for that class, so an empty,
	 * hidden marker is printed at the top of the page instead.
	 */
	public function photo_marker() {
		if ( self::opens_with_photo() ) {
			echo '<span class="hr-over-photo sl-esf-blog-marker" hidden></span>';
		}
	}

	/**
	 * Live shows "Category: Places to go"; the theme takes the "Category: " off. Put it back.
	 */
	public function keep_archive_prefix() {
		remove_filter( 'get_the_archive_title_prefix', 'blueworx_blog_archive_title_prefix' );
	}

	/**
	 * Minutes to read a text, counted as the live site counts them: words over 200, rounded down, at least one.
	 *
	 * @param string $text Post content.
	 * @return int 0 when there is nothing to read.
	 */
	public static function read_minutes( $text ) {
		$words = str_word_count( wp_strip_all_tags( (string) $text ) );
		return $words > 0 ? max( 1, (int) floor( $words / self::WORDS_PER_MINUTE ) ) : 0;
	}

	/**
	 * @param int    $minutes The theme's count.
	 * @param string $content The post's content.
	 * @return int
	 */
	public static function filter_read_minutes( $minutes, $content = '' ) {
		return self::read_minutes( $content );
	}

	public function enqueue_assets() {
		if ( ! self::is_blog_page() ) {
			return;
		}
		$deps = wp_style_is( 'blueworx-frame', 'registered' ) ? array( 'blueworx-frame' ) : array();
		wp_enqueue_style( 'sl-esf-blog', SL_ESF_PLUGIN_URL . 'assets/sl-esf-blog.css', $deps, SL_ESF_VERSION );

		$banner = self::banner_url();
		if ( '' !== $banner && ! is_singular( 'post' ) ) {
			wp_add_inline_style( 'sl-esf-blog', '.sl-esf-blog{--hr-blog-banner-image:url("' . esc_url_raw( $banner ) . '")}' );
		}

		if ( ! is_singular( 'post' ) ) {
			wp_enqueue_script(
				'sl-esf-blog',
				SL_ESF_PLUGIN_URL . 'assets/sl-esf-blog.js',
				array(),
				SL_ESF_VERSION,
				array(
					'in_footer' => true,
					'strategy'  => 'defer',
				)
			);
		}
	}
}
