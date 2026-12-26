// The built-in search results, listing and related-properties templates (no Elementor).
//
// The test site has no Elementor and no Hiraste properties, so each run adds a small set-up plugin of its own
// (a "property" and "unit" post type, "destinations" and "collections" taxonomies, fifteen properties with units)
// and takes it away again, with the properties it made.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-templates-set-up.php');
const THEME_DIR = path.join(MU_DIR, '..', 'themes', 'sl-esf-tpl-classic');
const SETTINGS = '/wp-admin/options-general.php?page=sl-esf-property-templates';

// Villas 1 to 14 sleep (number + 1) people in (number mod 3 + 1) bedrooms; villas 1 to 6 are in Templeshire, the
// rest in Otherland; every third one is in the Seaside collection. The last one has a title that must be escaped.
const SET_UP = `<?php
// A classic theme whose header opens the main element (like Enhance), for the requests that ask for it.
if ( isset( $_GET['sl_esf_classic'] ) ) {
	$sl_esf_theme = function () { return 'sl-esf-tpl-classic'; };
	add_filter( 'stylesheet', $sl_esf_theme );
	add_filter( 'template', $sl_esf_theme );
}
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	register_post_type( 'unit', [ 'public' => true, 'label' => 'Units' ] );
	register_taxonomy( 'destinations', 'property', [ 'public' => true, 'label' => 'Destinations' ] );
	register_taxonomy( 'collections', 'property', [ 'public' => true, 'label' => 'Collections' ] );
	// Elementor's template post type, so the related loop item's template can be found by its name.
	register_post_type( 'elementor_library', [ 'public' => false, 'show_ui' => false, 'label' => 'Templates' ] );

	if ( isset( $_GET['sl_esf_tpl_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit', 'page', 'elementor_library', 'wp_template_part' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_tpl_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		delete_option( 'sl_esf_tpl_set_up_done' );
		delete_option( 'sl_esf_builtin_templates' );
		exit( 'cleaned' );
	}

	// What the page's head does: SEO tags ask for the excerpt, which runs the content filter.
	if ( isset( $_GET['sl_esf_excerpt'] ) ) {
		add_action( 'wp_head', function () {
			echo '<!--EXCERPT[' . esc_html( get_the_excerpt() ) . ']-->';
		}, 1 );
	}
	// WordPress's own page size is bigger than the built-in grid's: the page past the grid's first must still exist.
	if ( isset( $_GET['sl_esf_wp_page_size'] ) ) {
		add_filter( 'pre_option_posts_per_page', function () { return 20; } );
	}
	// A block theme's template that chose its own header and footer parts (made here, so the test does not depend on the active
	// theme's parts) and put its own blocks around them: a sticky group round the header, and a main block of its own.
	if ( isset( $_GET['sl_esf_custom_parts'] ) ) {
		$parts = [
			'sl-esf-test-banner' => [ 'uncategorized', '<!-- wp:paragraph --><p class="sl-esf-test-banner">Test banner</p><!-- /wp:paragraph -->' ],
			'sl-esf-test-footer' => [ 'footer', '<!-- wp:paragraph --><p class="sl-esf-test-footer">Test footer</p><!-- /wp:paragraph -->' ],
		];
		foreach ( $parts as $slug => $part ) {
			if ( ! get_block_template( get_stylesheet() . '//' . $slug, 'wp_template_part' ) ) {
				$id = wp_insert_post( [ 'post_type' => 'wp_template_part', 'post_status' => 'publish', 'post_name' => $slug, 'post_title' => $slug, 'post_content' => $part[1], 'meta_input' => [ '_sl_esf_tpl_fixture' => '1' ] ] );
				wp_set_object_terms( $id, get_stylesheet(), 'wp_theme' );
				wp_set_object_terms( $id, $part[0], 'wp_template_part_area' );
			}
		}
		add_filter( 'template_include', function ( $template ) {
			global $_wp_current_template_content;
			$_wp_current_template_content = '<!-- wp:group {"className":"sl-esf-test-sticky"} --><div class="wp-block-group sl-esf-test-sticky"><!-- wp:template-part {"slug":"sl-esf-test-banner","tagName":"header"} /--></div><!-- /wp:group -->'
				. '<!-- wp:group {"tagName":"main"} --><main class="wp-block-group"><!-- wp:paragraph --><p>TEMPLATE-OWN-CONTENT</p><!-- /wp:paragraph --></main><!-- /wp:group -->'
				. ( 'no-footer' === $_GET['sl_esf_custom_parts'] ? '' : '<!-- wp:template-part {"slug":"sl-esf-test-footer"} /-->' );
			return $template;
		}, 10 );
		// Says whether the header was drawn before the page head was printed.
		add_filter( 'render_block', function ( $html, $block ) {
			if ( 'core/template-part' === $block['blockName'] && ! headers_sent() && empty( $block['attrs']['area'] ) && 'sl-esf-test-banner' === ( $block['attrs']['slug'] ?? '' ) ) {
				header( 'X-Sl-Header-Drawn: ' . ( 0 === did_action( 'wp_head' ) ? 'before-head' : 'after-head' ) );
			}
			return $html;
		}, 10, 2 );
	}
	// Elementor related lists, one after another, as a page with a desktop list and a mobile list draws them; one with an inner
	// widget wrapper (which holds the widget's padding and margins) and one without.
	if ( isset( $_GET['sl_esf_inner'] ) ) {
		add_action( 'template_redirect', function () {
			$id   = (int) get_page_by_path( 'single-property-related-loop-item', OBJECT, 'elementor_library' )->ID;
			$make = function ( $inner ) use ( $id ) {
				return new class( $id, $inner ) {
					private $i; private $w;
					function __construct( $i, $w ) { $this->i = $i; $this->w = $w; }
					function get_name() { return 'loop-grid'; }
					function get_settings( $key = null ) { return 'template_id' === $key ? $this->i : null; }
					function has_widget_inner_wrapper() { return $this->w; }
				};
			};
			$draw = function ( $widget ) {
				do_action( 'elementor/frontend/widget/before_render', $widget );
				ob_start();
				do_action( 'elementor/widget/before_render_content', $widget );
				$out = ob_get_clean();
				do_action( 'elementor/frontend/widget/after_render', $widget );
				return $out;
			};
			setup_postdata( $GLOBALS['post'] = get_queried_object() );
			$describe = function ( $html ) {
				$lists = substr_count( $html, 'class="sl-esf-related"' );
				$kind  = 0 === strpos( $html, '<div class="elementor-widget-container"><section class="sl-esf-related"' ) ? 'wrapped' : ( 0 === strpos( $html, '<section class="sl-esf-related"' ) ? 'bare' : 'other' );
				return $kind . ':' . $lists;
			};
			$out = [];
			// A list already drawn by a shortcode in the page's content leaves no room for the widget's.
			if ( 'shortcode-first' === $_GET['sl_esf_inner'] ) {
				$out[] = ( false !== strpos( do_shortcode( '[hiraste_related_properties]' ), 'sl-esf-related' ) ? 'shortcode-list' : 'shortcode-none' );
			}
			$out[] = $describe( $draw( $make( true ) ) );
			$out[] = $describe( $draw( $make( false ) ) );
			$out[] = $describe( $draw( $make( true ) ) );
			$out[] = ( '' === do_shortcode( '[hiraste_related_properties]' ) ? 'shortcode-none' : 'shortcode-list' );
			header( 'Content-Type: text/plain' );
			echo implode( '#', $out );
			exit;
		}, 5 );
	}
	// A property whose own content holds the shortcode.
	if ( isset( $_GET['sl_esf_shortcode_content'] ) ) {
		add_filter( 'the_content', function ( $content ) {
			return is_singular( 'property' ) ? $content . '[hiraste_related_properties count="2"]' : $content;
		}, 5 );
	}
	// What the shortcode, the block and the current post do when asked for in the middle of a page.
	if ( isset( $_GET['sl_esf_inline'] ) ) {
		add_action( 'template_redirect', function () {
			$post = get_page_by_path( 'shortcode-results' );
			setup_postdata( $GLOBALS['post'] = $post );
			do_shortcode( '[hiraste_property_results per_page="2" order="newest"]' );
			$same = get_the_ID() === $post->ID ? 'same' : 'changed';
			$block = do_blocks( '<!-- wp:hiraste/property-results {"align":"wide","perPage":2,"order":"newest"} /-->' );
			header( 'Content-Type: text/plain' );
			echo $same . '#' . ( false !== strpos( $block, 'alignwide' ) ? 'aligned' : 'not-aligned' );
			exit;
		}, 5 );
	}
	// Asks the filter that decides whether Elementor draws a widget, with stand-in widgets.
	if ( isset( $_GET['sl_esf_widgets'] ) ) {
		add_action( 'template_redirect', function () {
			$widget = function ( $name, $id ) {
				return new class( $name, $id ) {
					private $n; private $i;
					function __construct( $n, $i ) { $this->n = $n; $this->i = $i; }
					public $set = []; function get_name() { return $this->n; }
					function get_settings( $key = null ) { return 'template_id' === $key ? $this->i : null; }
				};
			};
			$id = (int) get_page_by_path( 'single-property-related-loop-item', OBJECT, 'elementor_library' )->ID;
			// The replaced list's own query is emptied; no other widget is touched.
			$mine = $widget( 'loop-grid', $id ); $other = $widget( 'loop-grid', $id + 999 );
			$asked = [ 'post_type' => 'property', 'posts_per_page' => 3 ];
			$mine->set = apply_filters( 'elementor/query/query_args', $asked, $mine ) !== $asked ? [ 1 ] : [];
			$other->set = apply_filters( 'elementor/query/query_args', $asked, $other ) !== $asked ? [ 1 ] : [];
			// Any other list of posts the replaced list asks for (current query, a related fallback) finds nothing, only while it draws.
			$count = function () { return ( new WP_Query( [ 'post_type' => 'property', 'posts_per_page' => 1, 'fields' => 'ids' ] ) )->post_count; };
			do_action( 'elementor/frontend/widget/before_render', $other );
			$during_other = $count();
			do_action( 'elementor/frontend/widget/after_render', $other );
			// The replaced list draws nothing itself (Elementor then skips its content filter): the built-in list follows it.
			do_action( 'elementor/frontend/widget/before_render', $mine );
			$during_mine = $count();
			// Inside the widget's wrapper, before it draws its own (here empty) content.
			ob_start();
			do_action( 'elementor/widget/before_render_content', $mine );
			$mine_out = ob_get_clean();
			do_action( 'elementor/frontend/widget/after_render', $mine );
			$after = $count();
			header( 'Content-Type: text/plain' );
			echo "queries:$during_other,$during_mine,$after#";
			echo ( $mine->set ? 'emptied' : 'untouched' ) . ',' . ( $other->set ? 'emptied' : 'untouched' ) . '#';
			// What each widget's drawn content becomes: the replaced list's place holds the built-in list, nothing else changes.
			$blanked = function ( $w ) { return '' === apply_filters( 'elementor/widget/render_content', '<p>old</p>', $w ) ? 'blanked' : 'kept'; };
			echo ( false !== strpos( $mine_out, 'sl-esf-related' ) ? 'drawn' : 'nothing' ) . '|';
			echo implode( '|', [ $blanked( $widget( 'loop-grid', $id ) ), $blanked( $widget( 'loop-grid', $id + 999 ) ), $blanked( $widget( 'heading', $id ) ) ] );
			exit;
		}, 5 );
	}

	// Where the list goes when an Elementor template draws the page: a Post Content widget before the related grid, the grid
	// before the content, and a template with no related grid at all. Each answers where the list was drawn.
	if ( isset( $_GET['sl_esf_order'] ) ) {
		add_action( 'template_redirect', function () {
			$id   = (int) get_page_by_path( 'single-property-related-loop-item', OBJECT, 'elementor_library' )->ID;
			$grid = new class( $id ) {
				private $i; function __construct( $i ) { $this->i = $i; }
				function get_name() { return 'loop-grid'; }
				function get_settings( $key = null ) { return 'template_id' === $key ? $this->i : null; }
			};
			$post = new class() { function get_name() { return 'theme-post-content'; } function get_settings( $key = null ) { return null; } };
			setup_postdata( $GLOBALS['post'] = get_queried_object() );
			$has   = function ( $html ) { return false !== strpos( $html, 'sl-esf-related' ) ? 'list' : 'none'; };
			$grid_draws = function () use ( $grid ) {
				do_action( 'elementor/frontend/widget/before_render', $grid );
				ob_start();
				do_action( 'elementor/widget/before_render_content', $grid );
				$drawn = ob_get_clean();
				do_action( 'elementor/frontend/widget/after_render', $grid );
				return $drawn;
			};
			$content_draws = function () use ( $post ) {
				do_action( 'elementor/frontend/widget/before_render', $post );
				$out = apply_filters( 'the_content', '<p>Property text</p>' );
				do_action( 'elementor/frontend/widget/after_render', $post );
				return $out;
			};
			$case = sanitize_key( wp_unslash( $_GET['sl_esf_order'] ) );
			$out  = [];
			if ( 'content-first' === $case ) {
				$out[] = 'content:' . $has( $content_draws() );
				$out[] = 'grid:' . $has( $grid_draws() );
			} elseif ( 'grid-first' === $case ) {
				$out[] = 'grid:' . $has( $grid_draws() );
				$out[] = 'content:' . $has( $content_draws() );
				$out[] = 'shortcode:' . $has( do_shortcode( '[hiraste_related_properties]' ) );
			} else {
				$out[] = 'content:' . $has( $content_draws() );
			}
			// A header (or any other Elementor content) drawn first does not take the list.
			$out[] = 'header:' . $has( apply_filters( 'elementor/frontend/the_content', '<p>header</p>' ) );
			// The end of the single-property template.
			ob_start();
			do_action( 'elementor/theme/after_do_single' );
			$out[] = 'end:' . $has( ob_get_clean() );
			header( 'Content-Type: text/plain' );
			echo implode( '#', $out );
			exit;
		}, 5 );
	}
	// A smaller page, so the fifteen properties make more pages.
	if ( isset( $_GET['sl_esf_per_page'] ) ) {
		add_filter( 'sl_esf_builtin_per_page', function () { return 5; } );
	}
	// Says whether the grid asked WordPress to rank its properties by how well they match the words.
	if ( isset( $_GET['sl_esf_rank'] ) ) {
		add_filter( 'posts_request', function ( $sql, $q ) {
			if ( $q->get( 'sl_esf_rank_only' ) && ! headers_sent() ) {
				$order = (string) strstr( $sql, 'ORDER BY' );
				$where = (string) strstr( $sql, 'ORDER BY', true );
				header( 'X-Sl-Rank: ' . ( false !== stripos( $order, 'LIKE' ) ? 'ranked' : 'plain' ) . ( false !== stripos( $where, 'LIKE' ) ? '-narrowed' : '' ) );
			}
			return $sql;
		}, 10, 2 );
	}
	// An archive that sets its own page size.
	if ( isset( $_GET['sl_esf_archive_page_size'] ) ) {
		add_action( 'pre_get_posts', function ( $query ) {
			if ( $query->is_main_query() ) {
				$query->set( 'posts_per_archive_page', 20 );
			}
		} );
	}

	// Templeshire's own description is left out (its two fields stand in); Seaside, with no fields, shows its own.
	foreach ( [ [ 'Templeshire', 'destinations', 'Templeshire term words' ], [ 'Seaside', 'collections', 'Seaside term words' ] ] as $row ) {
		$term = get_term_by( 'name', $row[0], $row[1] );
		if ( $term && $row[2] !== $term->description ) {
			wp_update_term( $term->term_id, $row[1], [ 'description' => $row[2] ] );
		}
	}

	if ( 'v3' === get_option( 'sl_esf_tpl_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_tpl_set_up_done', 'v3' );
	flush_rewrite_rules();
	foreach ( [ 'Templeshire', 'Otherland' ] as $name ) {
		if ( ! term_exists( $name, 'destinations' ) ) {
			wp_insert_term( $name, 'destinations' );
		}
	}
	if ( ! term_exists( 'Seaside', 'collections' ) ) {
		wp_insert_term( 'Seaside', 'collections' );
	}
	// Templeshire has both descriptions; Otherland and Seaside have none.
	$templeshire = get_term_by( 'name', 'Templeshire', 'destinations' );
	update_term_meta( $templeshire->term_id, 'short_description', "Templeshire short first line\nTempleshire short second line <b>raw</b>" );
	update_term_meta( $templeshire->term_id, 'secondary_description', 'Templeshire secondary words' );
	$mark = [ '_sl_esf_tpl_fixture' => '1' ];
	wp_insert_post( [ 'post_type' => 'elementor_library', 'post_status' => 'publish', 'post_title' => 'single-property-related-loop-item', 'post_name' => 'single-property-related-loop-item', 'meta_input' => $mark ] );
	wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Shortcode Results', 'post_name' => 'shortcode-results', 'post_content' => '[hiraste_property_results per_page="3" columns="2" order="newest"]', 'meta_input' => $mark ] );
	for ( $i = 1; $i <= 14; $i++ ) {
		$unit = wp_insert_post( [ 'post_type' => 'unit', 'post_status' => 'publish', 'post_title' => 'Template Unit ' . $i, 'meta_input' => $mark + [ 'total_guests' => $i + 1, 'total_bedrooms' => $i % 3 + 1 ] ] );
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => 'Template Villa ' . $i, 'meta_input' => $mark + [ 'select_units' => [ $unit ] ], 'post_date' => gmdate( 'Y-m-d H:i:s', time() - ( 100 - $i ) * 86400 ) ] );
		wp_set_object_terms( $id, $i <= 6 ? 'Templeshire' : 'Otherland', 'destinations' );
		if ( 0 === $i % 3 ) {
			wp_set_object_terms( $id, 'Seaside', 'collections' );
		}
	}
	wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => 'Template Villa Escape <i>x</i> & "Co"', 'meta_input' => $mark, 'post_date' => gmdate( 'Y-m-d H:i:s', time() - 99 * 86400 ) ] );
} );
`;

const THEME = {
  'style.css': '/*\\nTheme Name: SL ESF Tpl Classic\\nDescription: A test theme whose header opens the main element, like Enhance.\\n*/\\n',
  'index.php': "<?php get_header(); echo '<p>Classic index</p>'; get_footer();\\n",
  'header.php': `<!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head><meta charset="<?php bloginfo( 'charset' ); ?>" /><meta name="viewport" content="width=device-width, initial-scale=1" /><?php wp_head(); ?></head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="sl-esf-classic-header">Classic header</header>
<?php if ( empty( $_GET['sl_esf_nomain'] ) ) : ?><main id="content" class="blueworx-main"><?php endif; ?>
`,
  'footer.php': `<?php if ( empty( $_GET['sl_esf_nomain'] ) ) : ?></main><?php endif; ?>
<footer class="sl-esf-classic-footer">Classic footer</footer>
<?php wp_footer(); ?>
</body>
</html>
`,
};

async function signIn(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/wp-login.php', { timeout: 60_000 });
  await page.fill('#user_login', ADMIN_USER);
  await page.fill('#user_pass', ADMIN_PASS);
  await page.click('#wp-submit');
  await page.waitForURL(/wp-admin/, { waitUntil: 'commit', timeout: 60_000 });
  return { context, page };
}

// The cards on a page: each card's property name and the address its name links to.
async function cards(request, url) {
  const response = await request.get(url);
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).not.toMatch(PHP_ERROR);
  const names = [...body.matchAll(/<h3 class="sl-esf-card__title"><a href="[^"]*\/property\/[^"]*">([^<]*)<\/a><\/h3>/g)].map((m) => m[1]);
  return { body, names, headers: response.headers() };
}

test.describe.serial('Built-in property templates', () => {
  let admin;

  test.beforeAll(async ({ browser, request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.mkdirSync(THEME_DIR, { recursive: true });
    for (const [name, content] of Object.entries(THEME)) {
      fs.writeFileSync(path.join(THEME_DIR, name), content);
    }
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the properties.
    await request.get('/', { timeout: 90_000 });
    admin = await signIn(browser);
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_tpl_cleanup=1', { timeout: 60_000 });
    await admin?.context.close();
    fs.rmSync(MU_FILE, { force: true });
    fs.rmSync(THEME_DIR, { recursive: true, force: true });
  });

  async function setSwitches(on) {
    const page = admin.page;
    await page.goto(SETTINGS);
    for (const key of ['search', 'archive', 'related']) {
      // Set directly: a plugin's admin popup (SureForms) can sit over the switch and take a click.
      await page.locator(`input[name="templates[${key}]"]`).evaluate((el, value) => { el.checked = value; }, on.includes(key));
    }
    await Promise.all([page.waitForURL(/updated=1/), page.click('.bw-savebar button[type="submit"]')]);
  }

  test('with every switch off, nothing changes: no built-in page, no built-in cards', async ({ request }) => {
    for (const url of ['/?s=Villa&post_type=property', '/property/', '/destinations/templeshire/']) {
      const response = await request.get(url);
      expect(response.status(), url).toBe(200);
      const body = await response.text();
      expect(body).not.toMatch(PHP_ERROR);
      expect(body, url).not.toContain('sl-esf-built-in-page');
      expect(body, url).not.toContain('sl-esf-card__title');
    }
  });

  test('the settings page holds the four switches in the admin design, all off to begin with', async () => {
    await admin.page.goto(SETTINGS);
    await expect(admin.page.locator('h1.bw-pagehead__h1')).toHaveText('Property templates');
    for (const key of ['search', 'archive', 'related', 'single']) {
      await expect(admin.page.locator(`input[name="templates[${key}]"]`)).not.toBeChecked();
    }
    await expect(admin.page.locator('.bw-switch')).toHaveCount(4);
  });

  test('saving needs the page\'s own form: a post with no nonce changes nothing', async () => {
    const response = await admin.context.request.post('/wp-admin/admin-post.php', {
      form: { action: 'sl_esf_save_property_templates', 'templates[search]': '1' },
      maxRedirects: 0,
    });
    expect(response.status()).toBeGreaterThanOrEqual(400);
    await admin.page.goto(SETTINGS);
    await expect(admin.page.locator('input[name="templates[search]"]')).not.toBeChecked();
  });

  test('a signed-out visitor cannot open the settings or save them', async ({ request }) => {
    const page = await request.get(SETTINGS, { maxRedirects: 0 });
    expect(page.status()).toBe(302);
    const post = await request.post('/wp-admin/admin-post.php', { form: { action: 'sl_esf_save_property_templates', 'templates[search]': '1' }, maxRedirects: 0 });
    expect(post.status()).toBeGreaterThanOrEqual(300);
    expect(await (await request.get('/?s=Villa&post_type=property')).text()).not.toContain('sl-esf-built-in-page');
  });

  test('switching on saves, and the page shows the switches as on', async () => {
    await setSwitches(['search', 'archive', 'related']);
    for (const key of ['search', 'archive', 'related']) {
      await expect(admin.page.locator(`input[name="templates[${key}]"]`)).toBeChecked();
    }
  });

  test('search results show built-in cards, 12 to a page, and page 2 carries on from page 1', async ({ request }) => {
    const first = await cards(request, '/?s=Villa&post_type=property&shuffle=77');
    expect(first.body).toContain('sl-esf-built-in-page');
    // As live: every search is headed "Search Results"; the words searched for are in the Where box.
    expect(first.body).toMatch(/<h1 class="sl-esf-page__title">Search Results<\/h1>/);
    expect(first.names).toHaveLength(12);
    expect(first.body).not.toMatch(/elementor/i);
    expect(first.headers['cache-control'] || '').not.toContain('no-store');

    const link = first.body.match(/href="([^"]*\/page\/2\/[^"]*)"/);
    expect(link, 'a link to page 2').toBeTruthy();
    const next = link[1].replace(/&#0?38;|&amp;/g, '&');
    expect(next).toMatch(/[?&]s=Villa/);
    expect(next).toMatch(/[?&]shuffle=77/);
    const second = await cards(request, next);
    expect(second.names).toHaveLength(3);
    expect(new Set([...first.names, ...second.names]).size).toBe(15);

    // The same order number gives the same order.
    expect((await cards(request, '/?s=Villa&post_type=property&shuffle=77')).names).toEqual(first.names);
  });

  test('the page keeps the header and footer the theme chose for it, with the blocks around them, and draws them before the page head', async ({ request }) => {
    const chosen = await cards(request, '/?s=Villa&post_type=property&shuffle=77&sl_esf_custom_parts=1');
    const body = chosen.body;
    const sticky = body.indexOf('sl-esf-test-sticky');
    const banner = body.indexOf('Test banner');
    const main = body.indexOf('id="sl-esf-main"');
    const footer = body.indexOf('Test footer');

    // The group round the header stays, with the header (found by its tag) inside it; the template's own content is replaced
    // by the results, once; the footer follows.
    expect(sticky).toBeGreaterThan(-1);
    expect(banner).toBeGreaterThan(sticky);
    expect(main).toBeGreaterThan(banner);
    expect(footer).toBeGreaterThan(main);
    expect(body).not.toContain('TEMPLATE-OWN-CONTENT');
    expect((body.match(/id="sl-esf-main"/g) || []).length).toBe(1);
    expect(chosen.names).toHaveLength(12);
    // The header was drawn before the page head was printed.
    expect(chosen.headers['x-sl-header-drawn']).toBe('before-head');

    // A template that holds a header but no footer still has the theme's own footer, after the results.
    const noFooter = await cards(request, '/?s=Villa&post_type=property&shuffle=77&sl_esf_custom_parts=no-footer');
    expect(noFooter.body).toContain('Test banner');
    expect(noFooter.body).not.toContain('Test footer');
    expect(noFooter.body.indexOf('<footer', noFooter.body.indexOf('id="sl-esf-main"'))).toBeGreaterThan(-1);

    // Without the test's template, the theme's own parts are used and not these.
    const plain = await cards(request, '/?s=Villa&post_type=property&shuffle=77');
    expect(plain.body).not.toContain('Test banner');
    expect(plain.body).toContain('id="sl-esf-main"');
  });

  test('a search with no order number is shuffled and kept out of caches', async ({ request }) => {
    const seen = new Set();
    for (let i = 0; i < 5; i++) {
      const page = await cards(request, '/?s=Villa&post_type=property');
      expect(page.headers['cache-control'] || '').toContain('no-store');
      seen.add(page.names.join('|'));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  test('the search form\'s guest choice narrows the results the same way as before', async ({ request }) => {
    // Villa n sleeps n + 1: ten guests needs villa 9 and up (villas 9 to 14, six of them).
    const page = await cards(request, '/?s=Villa&post_type=property&guests=10&units=&unit_boxes=&shuffle=5');
    expect(page.names.sort()).toEqual(['Template Villa 10', 'Template Villa 11', 'Template Villa 12', 'Template Villa 13', 'Template Villa 14', 'Template Villa 9']);
    const none = await cards(request, '/?s=Villa&post_type=property&guests=99&shuffle=5');
    expect(none.names).toHaveLength(0);
    expect(none.body).toContain('No properties found.');
  });

  test('a card shows the place and the name, and links to the property (no sleeps line, as live)', async ({ request }) => {
    const page = await cards(request, '/?s=Template+Villa+3&post_type=property&shuffle=5');
    expect(page.names).toContain('Template Villa 3');
    expect(page.body).toMatch(/<p class="sl-esf-card__place">Templeshire<\/p>/);
    expect(page.body).not.toContain('sl-esf-card__facts');
    expect(page.body).not.toContain('Sleeps 4');
    expect(page.body).toMatch(/<a class="sl-esf-card__view" href="[^"]*\/property\/template-villa-3\/?"/);
  });

  test('a property name is escaped on the card', async ({ request }) => {
    const page = await cards(request, '/?s=Escape&post_type=property&shuffle=5');
    // WordPress writes the ampersand as &#038; or &amp; depending on its version; either is escaped.
    expect(page.body).toMatch(/Template Villa Escape &lt;i&gt;x&lt;\/i&gt; (&amp;|&#038;) &#8220;Co&#8221;/);
    expect(page.body).not.toContain('Escape <i>x</i>');
  });

  test('a destination page lists only its own properties, with its name as the heading', async ({ request }) => {
    const page = await cards(request, '/destinations/templeshire/?shuffle=5');
    expect(page.body).toContain('sl-esf-built-in-page');
    expect(page.body).toMatch(/<h1 class="sl-esf-page__title">Templeshire<\/h1>/);
    expect(page.names.sort()).toEqual([1, 2, 3, 4, 5, 6].map((n) => 'Template Villa ' + n));

    const collection = await cards(request, '/collections/seaside/?shuffle=5');
    expect(collection.names.sort()).toEqual([12, 3, 6, 9].map((n) => 'Template Villa ' + n).sort());
  });

  test('the property listing shows every property', async ({ request }) => {
    const page = await cards(request, '/property/?shuffle=5');
    expect(page.body).toContain('sl-esf-built-in-page');
    expect(page.names).toHaveLength(12);
    const link = page.body.match(/href="([^"]*\/page\/2\/[^"]*)"/);
    expect(link).toBeTruthy();
  });

  test('search results page shows the search form, filled with the search', async ({ request }) => {
    const page = await cards(request, '/?s=Villa&post_type=property&shuffle=5');
    const title = page.body.indexOf('sl-esf-page__title');
    const form = page.body.indexOf('class="sl-esf__form"');
    const results = page.body.indexOf('sl-esf-page__results');
    expect(form).toBeGreaterThan(title);
    expect(results).toBeGreaterThan(form);
    expect(page.body).toMatch(/<input[^>]*value="Villa"/);
  });

  test('search results page shows the property count', async ({ request }) => {
    const page = await cards(request, '/?s=Villa&post_type=property&shuffle=5');
    expect(page.body).toMatch(/<h3 class="archive_count_h3">15 Positively perfect places curated by us<\/h3>/);
    expect(page.body).not.toContain('elementor-heading-title');
    expect(page.body.indexOf('archive_count_wrap')).toBeGreaterThan(page.body.indexOf('class="sl-esf__form"'));
    expect(page.body.indexOf('archive_count_wrap')).toBeLessThan(page.body.indexOf('sl-esf-page__results'));
  });

  test('category page shows both descriptions and the count', async ({ request }) => {
    const page = await cards(request, '/destinations/templeshire/?shuffle=5');
    const first = page.body.indexOf('Templeshire short first line<br />');
    expect(first).toBeGreaterThan(page.body.indexOf('sl-esf-page__title'));
    expect(page.body).toContain('Templeshire short second line &lt;b&gt;raw&lt;/b&gt;');
    const second = page.body.indexOf('Templeshire secondary words');
    const count = page.body.indexOf('archive_count_wrap');
    expect(second).toBeGreaterThan(first);
    expect(count).toBeGreaterThan(second);
    expect(page.body.indexOf('sl-esf-page__results')).toBeGreaterThan(count);
    expect(page.body).toMatch(/<h3 class="archive_count_h3">6 Positively perfect places curated by us<\/h3>/);
    // The words sit under the picture, not over it, with two orange lines from the picture down to them and one more
    // down to the cards.
    const headerEnd = page.body.indexOf('</header>', page.body.indexOf('sl-esf-page__title'));
    expect(first).toBeGreaterThan(headerEnd);
    const between = page.body.slice(headerEnd, first);
    expect(between).toContain('sl-esf-page__line');
    expect((between.match(/class="sl-esf-divider"/g) || []).length).toBe(2);
    const after = page.body.slice(count, page.body.indexOf('sl-esf-page__results'));
    expect((after.match(/class="sl-esf-divider"/g) || []).length).toBe(1);
    // With its two description fields filled in, the term's own description is not shown as well.
    expect(page.body).not.toContain('Templeshire term words');
  });

  test('a category with no description fields shows its own description instead', async ({ request }) => {
    const page = await cards(request, '/collections/seaside/?shuffle=5');
    expect(page.body).toMatch(/<div class="sl-esf-page__description">\s*<p>Seaside term words<\/p>/);
    expect(page.body.indexOf('Seaside term words')).toBeLessThan(page.body.indexOf('archive_count_wrap'));
  });

  test('a category with no descriptions shows no empty paragraphs', async ({ request }) => {
    const page = await cards(request, '/destinations/otherland/?shuffle=5');
    expect(page.body).toMatch(/<h1 class="sl-esf-page__title">Otherland<\/h1>/);
    const header = page.body.slice(page.body.indexOf('<main id="sl-esf-main"'), page.body.indexOf('sl-esf-page__results'));
    expect(header).not.toMatch(/<p[^>]*>\s*<\/p>/);
    expect(header).not.toMatch(/<div class="sl-esf-page__[a-z-]+">\s*<\/div>/);
    expect(header).not.toContain('sl-esf-page__short');
    expect(header).not.toContain('sl-esf-page__secondary');
    expect(header).toContain('archive_count_wrap');
  });

  test('classic theme: one main element', async ({ request }) => {
    for (const url of ['/?s=Villa&post_type=property&shuffle=5', '/destinations/templeshire/?shuffle=5']) {
      const classic = await cards(request, url + '&sl_esf_classic=1');
      expect(classic.body).toContain('Classic header');
      expect((classic.body.match(/<main[\s>]/g) || []).length, url).toBe(1);
      expect(classic.body.indexOf('<main id="content" class="blueworx-main">')).toBeLessThan(classic.body.indexOf('sl-esf-page__title'));
      expect(classic.body.indexOf('sl-esf-page__results')).toBeLessThan(classic.body.indexOf('</main>'));
      expect(classic.names.length).toBeGreaterThan(0);

      const own = await cards(request, url + '&sl_esf_classic=1&sl_esf_nomain=1');
      expect((own.body.match(/<main[\s>]/g) || []).length, url).toBe(1);
      expect((own.body.match(/<\/main>/g) || []).length, url).toBe(1);
    }
  });

  test('settings screen no longer mentions Elementor', async () => {
    await admin.page.goto(SETTINGS);
    expect(await admin.page.locator('body').innerText()).not.toMatch(/elementor/i);
  });

  test('a property page ends with related properties from its destination, never itself', async ({ request }) => {
    const response = await request.get('/property/template-villa-1/');
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).not.toMatch(PHP_ERROR);
    const related = body.slice(body.indexOf('sl-esf-related'));
    expect(body).toContain('You may also like');
    const names = [...related.matchAll(/<h3 class="sl-esf-related-card__title"><a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);
    expect(names).toHaveLength(5);
    expect(names).not.toContain('Template Villa 1');
    for (const name of names) {
      expect(['Template Villa 2', 'Template Villa 3', 'Template Villa 4', 'Template Villa 5', 'Template Villa 6']).toContain(name);
    }
    // Once, not twice.
    expect((body.match(/class="sl-esf-related"/g) || []).length).toBe(1);
  });

  test('an excerpt built in the page head neither carries the related list nor uses up its place on the page', async ({ request }) => {
    const response = await request.get('/property/template-villa-1/?sl_esf_excerpt=1');
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).not.toMatch(PHP_ERROR);
    const excerpt = body.match(/<!--EXCERPT\[([\s\S]*?)\]-->/);
    expect(excerpt, 'the head asked for the excerpt').toBeTruthy();
    expect(excerpt[1]).not.toContain('You may also like');
    expect((body.match(/class="sl-esf-related"/g) || []).length).toBe(1);
  });

  test('with the related switch on, the built-in list follows the Elementor list of that template even when that list drew nothing, and no other widget changes', async ({ request }) => {
    const answer = await (await request.get('/property/template-villa-1/?sl_esf_widgets=1')).text();
    expect(answer.trim()).toBe('queries:1,0,1#emptied,untouched#drawn|blanked|kept|kept');
  });

  test('every replaced Elementor related list gets its own copy, inside its inner wrapper when it has one', async ({ request }) => {
    const answer = await (await request.get('/property/template-villa-1/?sl_esf_inner=1')).text();
    // A desktop list and a mobile list both get the list; a shortcode afterwards adds no third.
    expect(answer.trim()).toBe('wrapped:1#bare:1#wrapped:1#shortcode-none');

    // A list a shortcode drew first is the page's one list: the widgets add none.
    const first = await (await request.get('/property/template-villa-1/?sl_esf_inner=shortcode-first')).text();
    expect(first.trim()).toBe('shortcode-list#other:0#other:0#other:0#shortcode-none');
  });

  test('the last page of results exists even when WordPress shows more to a page than the grid does', async ({ request }) => {
    // Fifteen properties match "Villa": twelve on page 1, three on page 2 (WordPress would have called page 2 empty and sent a 404).
    const page = await cards(request, '/page/2/?s=Villa&post_type=property&sl_esf_wp_page_size=1&shuffle=5');
    expect(page.names).toHaveLength(3);
    expect((await request.get('/property/page/2/?sl_esf_wp_page_size=1&shuffle=5')).status()).toBe(200);
  });

  test('the built-in list takes the Elementor list slot whichever side of the property content it is on, and closes the page when there is none', async ({ request }) => {
    const get = async (c) => (await (await request.get('/property/template-villa-1/?sl_esf_order=' + c)).text()).trim();
    // Content first: the content does not carry the list, the grid's place does, and nothing is added after.
    expect(await get('content-first')).toBe('content:none#grid:list#header:none#end:none');
    // Grid first: the content and a shortcode in it add no second list.
    expect(await get('grid-first')).toBe('grid:list#content:none#shortcode:none#header:none#end:none');
    // No related grid on the template: the page's end holds the list.
    expect(await get('no-grid')).toBe('content:none#header:none#end:list');
  });

  test('a page past the last page of the grid is a 404, and every page the grid has is not, whatever the own list of WordPress finds', async ({ request }) => {
    // Eight properties are in Otherland, which no title holds: the page's own list finds none, the grid finds two pages of five and three.
    const two = await cards(request, '/page/2/?s=Otherland&post_type=property&sl_esf_per_page=1&shuffle=5');
    expect(two.names).toHaveLength(3);
    expect((await request.get('/page/3/?s=Otherland&post_type=property&sl_esf_per_page=1&shuffle=5')).status()).toBe(404);
    // Words with a plus in the address (a pretty search address does the same) are the same words.
    expect((await cards(request, '/page/2/?s=Villa+1&post_type=property&sl_esf_per_page=1&shuffle=5')).names.length).toBeGreaterThan(0);
    // The search form's guest choice narrows the grid: six properties in two pages of five and one; the page's own list has three.
    const narrowed = '&s=Villa&post_type=property&guests=10&units=&unit_boxes=&sl_esf_per_page=1&shuffle=5';
    expect((await cards(request, '/page/2/?' + narrowed.slice(1))).names).toHaveLength(1);
    expect((await request.get('/page/3/?' + narrowed.slice(1))).status()).toBe(404);
  });

  test('a page asked to sort shows its cards in that order, not shuffled', async ({ request }) => {
    const up = await cards(request, '/?s=Villa&post_type=property&orderby=title&order=asc');
    expect(up.names).toEqual([...up.names].sort());
    expect(up.names[0]).toBe('Template Villa 1');
    expect(up.headers['cache-control'] || '').not.toContain('no-store');
    const down = await cards(request, '/?s=Villa&post_type=property&orderby=title&order=desc');
    expect(down.names[0]).toContain('Template Villa Escape');
    // The page links carry the sort to page 2.
    expect(up.body).toMatch(/orderby=title/);
  });

  test('sorting by relevance ranks the properties of the grid by the search words without narrowing them again', async ({ request }) => {
    const response = await request.get('/?s=Otherland&post_type=property&orderby=relevance&sl_esf_rank=1&shuffle=5');
    expect(response.status()).toBe(200);
    expect(response.headers()['x-sl-rank']).toBe('ranked');
    // Found by destination name, which no title holds: still all of them.
    expect((await response.text()).match(/class="sl-esf-card__title"/g)).toHaveLength(8);
  });

  test('a link checker (HEAD) gets the same 404 for a page past the last page of the grid', async ({ request }) => {
    expect((await request.head('/page/2/?s=Otherland&post_type=property&sl_esf_per_page=1&shuffle=5')).status()).toBe(200);
    expect((await request.head('/page/3/?s=Otherland&post_type=property&sl_esf_per_page=1&shuffle=5')).status()).toBe(404);
  });

  test('relevance sorting leaves out words with a minus, and does not break when only those are given', async ({ request }) => {
    const mixed = await request.get('/?s=Template+Villa+-Escape&post_type=property&orderby=relevance&sl_esf_rank=1&shuffle=5');
    expect(mixed.status()).toBe(200);
    expect(mixed.headers()['x-sl-rank']).toBe('ranked');
    const only = await request.get('/?s=-Escape&post_type=property&orderby=relevance&sl_esf_rank=1&shuffle=5');
    expect(only.status()).toBe(200);
    expect(only.headers()['x-sl-rank']).toBeUndefined();
    expect(await only.text()).not.toMatch(PHP_ERROR);
  });

  test('an archive that sets its own page size still links only to pages that exist', async ({ request }) => {
    const page = await cards(request, '/page/2/?s=Villa&post_type=property&sl_esf_archive_page_size=1&shuffle=5');
    expect(page.names).toHaveLength(3);
  });

  test('a property page that holds the shortcode shows the related list once', async ({ request }) => {
    const body = await (await request.get('/property/template-villa-1/?sl_esf_shortcode_content=1')).text();
    expect(body).not.toMatch(PHP_ERROR);
    expect((body.match(/class="sl-esf-related"/g) || []).length).toBe(1);
    const related = body.slice(body.indexOf('sl-esf-related'));
    expect([...related.matchAll(/class="sl-esf-related-card__title"/g)]).toHaveLength(2);
  });

  test('drawing results in the middle of a page leaves the current post alone, and the blocks keep their alignment', async ({ request }) => {
    const answer = await (await request.get('/?sl_esf_inline=1')).text();
    expect(answer.trim()).toBe('same#aligned');
  });

  test('the card styles apply to the built-in grids only, never to the Elementor results grid', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', 'assets', 'sl-esf-property-cards.css'), 'utf8');
    const unscoped = [...css.matchAll(/(.{0,26}).sl-esf-results__/g)].filter((m) => !m[1].endsWith('.sl-esf-results--built-in '));
    expect(unscoped.map((m) => m[0])).toEqual([]);
  });

  test('the shortcode and both blocks work on any page', async ({ request }) => {
    const page = await cards(request, '/shortcode-results/');
    expect(page.names).toHaveLength(3);
    expect(page.body).toContain('--sl-esf-results-columns-desktop:2');
    // Newest first: the three most recent properties.
    expect(page.names[0]).toBe('Template Villa 14');

    // Both blocks are on offer in the block editor.
    await admin.page.goto('/wp-admin/post-new.php?post_type=page', { timeout: 90_000 });
    for (const name of ['hiraste/property-results', 'hiraste/related-properties']) {
      await admin.page.waitForFunction((n) => window.wp && window.wp.blocks && window.wp.blocks.getBlockType(n), name, { timeout: 60_000 });
    }
  });

  test('switching one off brings its pages back to the Elementor template, the others stay built in', async ({ request }) => {
    await setSwitches(['archive']);
    expect(await (await request.get('/?s=Villa&post_type=property&shuffle=5')).text()).not.toContain('sl-esf-built-in-page');
    expect(await (await request.get('/destinations/templeshire/?shuffle=5')).text()).toContain('sl-esf-built-in-page');
    expect(await (await request.get('/property/template-villa-1/')).text()).not.toContain('sl-esf-related');
    // Off again: Elementor's own related list is drawn as before.
    expect((await (await request.get('/property/template-villa-1/?sl_esf_widgets=1')).text()).trim()).toBe('queries:1,1,1#untouched,untouched#nothing|kept|kept|kept');
  });

  test('results are one card per row by default, at any width, with no sideways scroll', async ({ browser }) => {
    await setSwitches(['search', 'archive', 'related']);
    const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    const page = await context.newPage();
    await page.goto('/?s=Villa&post_type=property&shuffle=5');
    const columns = async () => page.locator('.sl-esf-results__grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(await columns()).toBe(1);
    await page.setViewportSize({ width: 800, height: 900 });
    expect(await columns()).toBe(1);
    await page.setViewportSize({ width: 390, height: 800 });
    expect(await columns()).toBe(1);
    // No sideways scroll on a phone.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await context.close();
  });
});
