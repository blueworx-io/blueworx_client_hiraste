// The blog in the live site's look: the blog's own stylesheet and masonry script on the blog, its archives and posts
// only; the Blog page's picture as the list banner; the "page opens with a photo" marker that lets the header sit
// over it; "Category: " kept in front of a category's name; and read time counted as live counts it.
//
// The theme is not needed: the set-up plugin below makes the pages and plays the theme's part where it has to (the
// theme's filter that takes "Category: " off, and the theme asking for the read time).
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-blog-set-up.php');

const SET_UP = `<?php
// The theme's own filter, when the theme is not here: it takes "Category: " off archive titles.
add_action( 'after_setup_theme', function () {
	if ( ! function_exists( 'blueworx_blog_archive_title_prefix' ) ) {
		function blueworx_blog_archive_title_prefix() { return ''; }
		add_filter( 'get_the_archive_title_prefix', 'blueworx_blog_archive_title_prefix' );
	}
}, 1 );

add_action( 'template_redirect', function () {
	if ( isset( $_GET['sl_esf_blog_title'] ) ) {
		exit( 'TITLE[' . wp_strip_all_tags( get_the_archive_title() ) . ']' );
	}
	if ( isset( $_GET['sl_esf_blog_minutes'] ) ) {
		$words = function ( $n ) { return '<p>' . str_repeat( 'word ', $n ) . '</p>'; };
		wp_send_json( [
			'none'  => apply_filters( 'blueworx_blog_read_minutes', 9, '' ),
			'few'   => apply_filters( 'blueworx_blog_read_minutes', 9, $words( 30 ) ),
			'399'   => apply_filters( 'blueworx_blog_read_minutes', 9, $words( 399 ) ),
			'400'   => apply_filters( 'blueworx_blog_read_minutes', 9, $words( 400 ) ),
			'1720'  => apply_filters( 'blueworx_blog_read_minutes', 9, $words( 1720 ) ),
		] );
	}
} );

add_action( 'init', function () {
	if ( isset( $_GET['sl_esf_blog_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'post', 'page', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_blog_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		$cat = get_term_by( 'slug', 'blog-check-cat', 'category' );
		if ( $cat ) {
			wp_delete_term( $cat->term_id, 'category' );
		}
		$before = get_option( 'sl_esf_blog_before' );
		if ( is_array( $before ) ) {
			update_option( 'show_on_front', $before[0] );
			update_option( 'page_for_posts', $before[1] );
		}
		delete_option( 'sl_esf_blog_before' );
		exit( 'cleaned' );
	}

	if ( isset( $_GET['sl_esf_blog_ids'] ) ) {
		$out = [];
		foreach ( get_posts( [ 'post_type' => [ 'post', 'page' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_blog_fixture', 'meta_value' => '1' ] ) as $p ) {
			$out[ $p->post_name ] = $p->ID;
		}
		$cat = get_term_by( 'slug', 'blog-check-cat', 'category' );
		$out['cat'] = $cat ? (int) $cat->term_id : 0;
		wp_send_json( $out );
	}

	if ( get_option( 'sl_esf_blog_before' ) ) {
		return;
	}
	update_option( 'sl_esf_blog_before', [ get_option( 'show_on_front' ), (int) get_option( 'page_for_posts' ) ] );

	$fixture = [ '_sl_esf_blog_fixture' => '1' ];
	$picture = wp_insert_attachment( [ 'post_title' => 'blog-check-pic', 'post_name' => 'blog-check-pic', 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/blog-check-banner.png' ) ] );
	update_post_meta( $picture, '_wp_attached_file', 'blog-check-banner.png' );
	update_post_meta( $picture, '_sl_esf_blog_fixture', '1' );

	$cat  = wp_insert_term( 'Blog check cat', 'category', [ 'slug' => 'blog-check-cat' ] );
	$cats = is_wp_error( $cat ) ? [] : [ $cat['term_id'] ];

	$list = wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Blog check list', 'post_name' => 'blog-check-list', 'meta_input' => $fixture ] );
	set_post_thumbnail( $list, $picture );
	wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Blog check page', 'post_name' => 'blog-check-page', 'meta_input' => $fixture ] );
	update_option( 'show_on_front', 'page' );
	update_option( 'page_for_posts', $list );

	$with = wp_insert_post( [ 'post_status' => 'publish', 'post_title' => 'Blog check with picture', 'post_name' => 'blog-check-with', 'post_content' => 'Some words.', 'post_category' => $cats, 'meta_input' => $fixture ] );
	set_post_thumbnail( $with, $picture );
	wp_insert_post( [ 'post_status' => 'publish', 'post_title' => 'Blog check no picture', 'post_name' => 'blog-check-without', 'post_content' => 'Some words.', 'post_category' => $cats, 'meta_input' => $fixture ] );
}, 20 );
`;

let ids = {};

async function html(request, url) {
  const response = await request.get(url, { timeout: 60_000 });
  expect(response.status(), url).toBe(200);
  const body = await response.text();
  expect(body, url).not.toMatch(PHP_ERROR);
  return body;
}

const CSS = /id=["']sl-esf-blog-css["']/;
const JS = /id=["']sl-esf-blog-js["']/;
const MARKER = '<span class="hr-over-photo sl-esf-blog-marker" hidden></span>';

test.describe.serial('Blog in the live look', () => {
  test.setTimeout(90_000);

  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    await request.get('/', { timeout: 90_000 });
    ids = await (await request.get('/?sl_esf_blog_ids=1', { timeout: 60_000 })).json();
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_blog_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('the blog list gets the blog look, the Blog page picture as its banner, and the masonry script', async ({ request }) => {
    const body = await html(request, `/?page_id=${ids['blog-check-list']}`);
    expect(body).toMatch(/<body[^>]*class="[^"]*\bsl-esf-blog\b/);
    expect(body).toMatch(CSS);
    expect(body).toMatch(/--hr-blog-banner-image:url\("[^"]*blog-check-banner\.png"\)/);
    expect(body).toMatch(JS);
    expect(body).toContain(MARKER);
  });

  test('a category page gets the blog look and keeps "Category: " in its title', async ({ request }) => {
    const body = await html(request, `/?cat=${ids.cat}`);
    expect(body).toMatch(CSS);
    expect(body).toContain(MARKER);
    const title = await html(request, `/?cat=${ids.cat}&sl_esf_blog_title=1`);
    expect(title).toContain('TITLE[Category: Blog check cat]');
  });

  test('a post with a picture opens with it; a post without one has no marker; neither gets the masonry script', async ({ request }) => {
    const withPic = await html(request, `/?p=${ids['blog-check-with']}`);
    expect(withPic).toMatch(CSS);
    expect(withPic).toContain(MARKER);
    expect(withPic).not.toMatch(JS);
    expect(withPic).not.toContain('--hr-blog-banner-image');

    const without = await html(request, `/?p=${ids['blog-check-without']}`);
    expect(without).toMatch(CSS);
    expect(without).not.toContain(MARKER);
  });

  test('other pages and searches are left alone', async ({ request }) => {
    for (const url of [`/?page_id=${ids['blog-check-page']}`, '/?s=blog+check']) {
      const body = await html(request, url);
      expect(body, url).not.toContain('sl-esf-blog-css');
      expect(body, url).not.toContain(MARKER);
      expect(body, url).not.toMatch(/<body[^>]*class="[^"]*\bsl-esf-blog\b/);
    }
  });

  test('read time is whole minutes at 200 words a minute, rounded down, at least one', async ({ request }) => {
    const minutes = await (await request.get('/?sl_esf_blog_minutes=1', { timeout: 60_000 })).json();
    expect(minutes).toEqual({ none: 0, few: 1, 399: 1, 400: 2, 1720: 8 });
  });
});
