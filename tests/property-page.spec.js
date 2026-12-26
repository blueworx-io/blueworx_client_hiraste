// The built-in property page (no Elementor), behind the "Property pages" switch.
//
// Like tests/property-sections.spec.js, each run adds a small set-up plugin of its own (pictures, amenities, a unit, a
// review and a few properties) and takes it away again, with what it made. It also adds a tiny classic theme whose
// header opens the page's main element, as the Enhance theme's does, for the tests that need one.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-property-page-set-up.php');
const THEME_DIR = path.join(MU_DIR, '..', 'themes', 'sl-pp-classic');
const SETTINGS = '/wp-admin/options-general.php?page=sl-esf-property-templates';
const ROOT = '.sl-esf-property-page';
const ORDER = ['overview', 'gallery', 'about', 'plan-your-stay', 'amenities', 'units', 'team', 'reviews', 'getting-here', 'related'];

const SET_UP = `<?php
// The classic theme, for the requests that ask for it (before the theme is loaded).
if ( isset( $_GET['sl_pp_classic'] ) ) {
	$sl_pp_theme = function () { return 'sl-pp-classic'; };
	add_filter( 'stylesheet', $sl_pp_theme );
	add_filter( 'template', $sl_pp_theme );
}
add_shortcode( 'sl_pp_shortcode', function () { return '<span class="sl-pp-sc">Ppshortcode ran</span>'; } );

// After the plugin has registered its own property type, taxonomies and fields.
add_action( 'init', function () {
	$mark = '_sl_esf_pp_fixture';

	if ( isset( $_GET['sl_pp_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit', 'review', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => $mark, 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( [ 'amenities', 'destinations' ] as $taxonomy ) {
			foreach ( get_terms( [ 'taxonomy' => $taxonomy, 'hide_empty' => false, 'meta_key' => $mark, 'meta_value' => '1' ] ) as $term ) {
				wp_delete_term( $term->term_id, $taxonomy );
			}
		}
		delete_option( 'sl_esf_pp_set_up_done' );
		delete_option( 'sl_esf_builtin_templates' );
		exit( 'cleaned' );
	}

	if ( 'v1' === get_option( 'sl_esf_pp_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_pp_set_up_done', 'v1' );

	$picture = function ( $file ) use ( $mark ) {
		$id = wp_insert_attachment( [ 'post_title' => 'Pp ' . $file, 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/' . $file ) ] );
		update_post_meta( $id, '_wp_attached_file', $file );
		update_post_meta( $id, $mark, '1' );
		return (string) $id;
	};
	$pics = [];
	foreach ( [ 'one', 'two', 'three', 'feature', 'room', 'activity', 'location', 'team', 'amenity' ] as $name ) {
		$pics[ $name ] = $picture( 'pp-' . $name . '.png' );
	}

	$amenities = [];
	for ( $i = 1; $i <= 8; $i++ ) {
		$made = wp_insert_term( 'Ppamenity ' . $i, 'amenities' );
		if ( ! is_wp_error( $made ) ) {
			add_term_meta( $made['term_id'], $mark, '1', true );
			add_term_meta( $made['term_id'], 'featured_image', $pics['amenity'], true );
			$amenities[] = (int) $made['term_id'];
		}
	}
	$place = wp_insert_term( 'Ppland', 'destinations' );
	$place = is_wp_error( $place ) ? 0 : (int) $place['term_id'];
	if ( $place ) {
		add_term_meta( $place, $mark, '1', true );
	}

	// A unit belongs to one property, so each property that lists one gets its own.
	$unit   = wp_insert_post( [ 'post_type' => 'unit', 'post_status' => 'publish', 'post_title' => 'Ppunit One', 'meta_input' => [ $mark => '1', 'total_guests' => '4' ] ] );
	$unit2  = wp_insert_post( [ 'post_type' => 'unit', 'post_status' => 'publish', 'post_title' => 'Ppunit Two', 'meta_input' => [ $mark => '1', 'total_guests' => '2' ] ] );
	$review = wp_insert_post( [ 'post_type' => 'review', 'post_status' => 'publish', 'post_title' => 'Ppreviewer One', 'meta_input' => [ $mark => '1', 'review_copy' => 'Ppreview words' ] ] );

	$property = function ( $slug, $title, $meta ) use ( $mark ) {
		return wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => $title, 'post_name' => $slug, 'meta_input' => array_merge( [ $mark => '1' ], $meta ) ] );
	};

	$full = $property( 'sl-pp-full', 'Ppvilla Full', [
		'pricing_overview'     => 'From 100 a night',
		'location'             => 'Pptown, Ppshire',
		'total_units'          => '2',
		'total_guests'         => '8',
		'total_bedrooms'       => '4',
		'booking_link'         => 'https://example.com/book',
		'google_map_link'      => 'https://www.google.com/maps/@51.5,-0.12,15z',
		'image_gallery'        => [ $pics['two'], $pics['one'], $pics['three'] ],
		'_thumbnail_id'        => $pics['feature'],
		'tagline'              => 'Pptagline words',
		'short_description'    => "Ppshort line one\\nPpshort line two",
		'description'          => "Ppdesc para one\\n\\nPpdesc para two [sl_pp_shortcode]",
		'stay_details'         => 'Ppstay words',
		'room_image'           => $pics['room'],
		'room_description'     => 'Pproom words',
		'activity_image'       => $pics['activity'],
		'activity_description' => 'Ppactivity words',
		'location_image'       => $pics['location'],
		'location_description' => 'Pplocation words',
		'team_image'           => $pics['team'],
		'team_description'     => 'Ppteam words',
		'property_has_units'   => 'Yes',
		'select_units'         => [ (string) $unit ],
		'property_has_reviews' => 'Yes',
		'select_reviews'       => [ (string) $review ],
		'road_details'         => 'Pproad words',
		'rail_description'     => 'Pprail words',
		'air_details'          => 'Ppair words',
	] );
	wp_set_object_terms( $full, $amenities, 'amenities' );

	// The property related to the full one: same destination, nothing else.
	$other = $property( 'sl-pp-other', 'Ppvilla Other', [] );
	if ( $place ) {
		wp_set_object_terms( $full, [ $place ], 'destinations' );
		wp_set_object_terms( $other, [ $place ], 'destinations' );
	}

	// A title and nothing else.
	$property( 'sl-pp-bare', 'Ppvilla Bare', [] );

	// No gallery but a featured image, one part of Plan Your Stay, and units that are switched off.
	$property( 'sl-pp-featured', 'Ppvilla Featured', [
		'_thumbnail_id'      => $pics['feature'],
		'room_description'   => 'Pproom only words',
		'property_has_units' => 'No',
		'select_units'       => [ (string) $unit2 ],
		'stay_details'       => '<p>&nbsp;</p>',
	] );

	flush_rewrite_rules();
}, 120 );
`;

const THEME = {
  'style.css': '/*\nTheme Name: SL PP Classic\nDescription: A test theme whose header opens the main element, like Enhance.\n*/\n',
  'index.php': "<?php get_header(); echo '<p>Classic index</p>'; get_footer();\n",
  'header.php': `<!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head><meta charset="<?php bloginfo( 'charset' ); ?>" /><meta name="viewport" content="width=device-width, initial-scale=1" /><?php wp_head(); ?></head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<header class="sl-pp-classic-header">Classic header</header>
<?php if ( empty( $_GET['sl_pp_nomain'] ) ) : ?><main id="content" class="blueworx-main"><?php endif; ?>
`,
  'footer.php': `<?php if ( empty( $_GET['sl_pp_nomain'] ) ) : ?></main><?php endif; ?>
<footer class="sl-pp-classic-footer">Classic footer</footer>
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

async function body(request, url) {
  const response = await request.get(url);
  expect(response.status(), url).toBe(200);
  const text = await response.text();
  expect(text, url).not.toMatch(PHP_ERROR);
  return text;
}

test.describe.serial('Built-in property page', () => {
  let admin;

  test.beforeAll(async ({ browser, request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.mkdirSync(THEME_DIR, { recursive: true });
    for (const [name, content] of Object.entries(THEME)) {
      fs.writeFileSync(path.join(THEME_DIR, name), content);
    }
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the pictures, terms and properties.
    await request.get('/', { timeout: 90_000 });
    admin = await signIn(browser);
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_pp_cleanup=1', { timeout: 60_000 });
    await admin?.context.close();
    fs.rmSync(MU_FILE, { force: true });
    fs.rmSync(THEME_DIR, { recursive: true, force: true });
  });

  async function setSwitches(on) {
    const page = admin.page;
    await page.goto(SETTINGS);
    for (const key of ['search', 'archive', 'related', 'single']) {
      const box = page.locator(`input[name="templates[${key}]"]`);
      // Out from under the save bar that sits at the foot of the screen.
      await box.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await box.setChecked(on.includes(key), { force: true });
    }
    await Promise.all([page.waitForURL(/updated=1/), page.click('.bw-savebar button[type="submit"]')]);
  }

  test('switch off: a property page is drawn by the theme as before', async ({ request }) => {
    const page = await body(request, '/property/sl-pp-full/');
    expect(page).toContain('Ppvilla Full');
    expect(page).not.toContain('sl-esf-property-page');
    expect(page).not.toContain('id="overview"');
    expect(page).not.toContain('sl-esf-property-page-css');
    expect(page).not.toMatch(/<link rel="preload" as="image"[^>]*pp-two\.png/);
  });

  test('the settings page has a Property pages switch, off to begin with, that saves', async () => {
    await admin.page.goto(SETTINGS);
    const box = admin.page.locator('input[name="templates[single]"]');
    await expect(box).not.toBeChecked();
    await expect(admin.page.locator('.bw-switch', { has: box })).toContainText('Property pages');
    await setSwitches(['single']);
    await expect(admin.page.locator('input[name="templates[single]"]')).toBeChecked();
  });

  test('switch on: every section shows for a property with every field filled, in the order above', async ({ page }) => {
    await page.goto('/property/sl-pp-full/');
    const root = page.locator(ROOT);
    await expect(root).toHaveCount(1);
    expect(await root.locator('section[id]').evaluateAll((all) => all.map((s) => s.id))).toEqual(ORDER);

    const overview = root.locator('#overview');
    await expect(overview.locator('h1')).toHaveText('Ppvilla Full');
    await expect(overview).toContainText('From 100 a night');
    await expect(overview).toContainText('Pptown, Ppshire');
    const facts = (await overview.locator('.sl-esf-property-page__fact').allTextContents()).map((t) => t.replace(/\s+/g, ' ').trim());
    expect(facts).toEqual(['Units 2', 'Sleeps 8', 'Bedrooms 4']);
    await expect(overview.locator('a', { hasText: 'View on map' })).toHaveAttribute('href', 'https://www.google.com/maps/@51.5,-0.12,15z');
    await expect(overview.locator('.sl-favourite-btn')).toHaveCount(1);
    await expect(overview.locator('.sl-esf-amenities__item')).toHaveCount(6);
    await expect(overview.locator('.sl-esf-amenities__more a')).toHaveAttribute('href', '#amenities');

    // The gallery in the order it was saved, the first picture fetched at once and the rest when they are near.
    const pictures = root.locator('#gallery img');
    const sources = await pictures.evaluateAll((all) => all.map((img) => img.getAttribute('src').split('/').pop()));
    expect(sources).toEqual(['pp-two.png', 'pp-one.png', 'pp-three.png']);
    expect(await pictures.first().getAttribute('loading')).not.toBe('lazy');
    await expect(pictures.nth(1)).toHaveAttribute('loading', 'lazy');
    await expect(pictures.nth(2)).toHaveAttribute('loading', 'lazy');
    await expect(root.locator('#gallery [data-sl-esf-carousel]')).toHaveAttribute('data-sl-esf-carousel-ready', '1');

    // As on live: the tagline heads the description, and the short description is left out.
    await expect(root.locator('#about h2')).toHaveText('Pptagline words');
    await expect(root.locator('#about')).toContainText('Ppdesc para one');
    await expect(root.locator('#about')).not.toContainText('Ppshort line one');
    const plan = root.locator('#plan-your-stay');
    await expect(plan.locator('h2')).toHaveText('Plan Your Stay');
    await expect(plan).toContainText('Ppstay words');
    await expect(plan.locator('.sl-esf-property-page__closing')).toHaveText('However you choose to spend your time, Ppvilla Full offers the perfect backdrop for making memories.');
    expect(await plan.locator('h3').allInnerTexts()).toEqual(['Rooms', 'Activities', 'Location']);
    for (const [file, words] of [['pp-room.png', 'Pproom words'], ['pp-activity.png', 'Ppactivity words'], ['pp-location.png', 'Pplocation words']]) {
      await expect(plan.locator(`img[src$="${file}"]`)).toHaveCount(1);
      await expect(plan).toContainText(words);
    }

    await expect(root.locator('#amenities h2')).toHaveText('Amenities');
    await expect(root.locator('#amenities .sl-esf-amenities__item')).toHaveCount(8);
    await expect(root.locator('#units h2')).toHaveText('Units');
    // Units scroll three at a time, each fact with its drawing.
    await expect(root.locator('#units [data-sl-esf-carousel] .sl-esf-unit-card')).toHaveCount(1);
    await expect(root.locator('#units .sl-esf-unit-card__fact--guests')).toHaveText('Sleeps 4');
    await expect(root.locator('#team h2')).toHaveText('Meet The Team');
    await expect(root.locator('#team img[src$="pp-team.png"]')).toHaveCount(1);
    await expect(root.locator('#team')).toContainText('Ppteam words');
    await expect(root.locator('#reviews h2')).toHaveText('What Guests Say');
    await expect(root.locator('#reviews')).not.toContainText('We Keep Coming Back, So It Must Be Good!');
    await expect(root.locator('#reviews [data-sl-esf-carousel] .sl-esf-review-card')).toHaveCount(1);

    const here = root.locator('#getting-here');
    await expect(here.locator('h2')).toHaveText('Location & getting here');
    await expect(here.locator('[data-sl-esf-map]')).toHaveCount(1);
    expect(await here.locator('h3').allTextContents()).toEqual(['Access By Road', 'Access By Rail', 'Access By Air']);
    await expect(here.locator('.sl-esf-property-page__route svg')).toHaveCount(3);
    for (const words of ['Pproad words', 'Pprail words', 'Ppair words']) {
      await expect(here).toContainText(words);
    }

    await expect(root.locator('#related h2')).toHaveText('People Also Like');
    await expect(root.locator('#related .sl-esf-related-card__title')).toHaveText(['Ppvilla Other']);

    // As on live: the title sits on the featured photo (the header goes see-through over it), and orange lines join the parts.
    const banner = overview.locator('.sl-esf-property-page__banner.hr-over-photo');
    await expect(banner.locator('img.sl-esf-property-page__banner-image')).toHaveAttribute('src', /pp-feature\.png$/);
    await expect(banner.locator('h1')).toHaveText('Ppvilla Full');
    expect(await root.locator('.sl-esf-property-page__line').count()).toBeGreaterThan(4);
    await expect(overview.locator('.sl-esf-property-page__map-link svg')).toHaveCount(1);

    // Its own styles, and the unit dialog for the unit card.
    await expect(page.locator('link#sl-esf-property-page-css')).toHaveCount(1);
    await expect(page.locator('dialog[data-sl-esf-unit-dialog]')).toHaveCount(1);
  });

  test('a property with only a title shows the title and nothing empty', async ({ page }) => {
    // Nothing empty: no heading without something after it, no section with nothing in it.
    const nothingEmpty = async () => {
      const root = page.locator(ROOT);
      const bare = await root.evaluate((el) => {
        const problems = [];
        el.querySelectorAll('h2, h3').forEach((h) => {
          const next = h.nextElementSibling;
          if (!next || (!next.textContent.trim() && !next.querySelector('img, [data-sl-esf-map]'))) problems.push('heading: ' + h.textContent);
        });
        el.querySelectorAll('section').forEach((s) => {
          if (!s.textContent.trim() && !s.querySelector('img')) problems.push('section: ' + s.id);
        });
        return problems;
      });
      expect(bare).toEqual([]);
    };

    await page.goto('/property/sl-pp-bare/');
    const root = page.locator(ROOT);
    expect(await root.locator('section[id]').evaluateAll((all) => all.map((s) => s.id))).toEqual(['overview']);
    await expect(root.locator('h1')).toHaveText('Ppvilla Bare');
    await expect(root.locator('h2')).toHaveCount(0);
    // No pictures (the favourite button's own heart aside).
    await expect(root.locator('img:not(.sl-favourite-btn img)')).toHaveCount(0);
    await expect(root.locator('a', { hasText: 'Book now' })).toHaveCount(0);
    await expect(root.locator('.sl-esf-property-page__facts')).toHaveCount(0);
    await nothingEmpty();

    // No gallery: the featured image alone. One part of Plan Your Stay. Units switched off: no units.
    await page.goto('/property/sl-pp-featured/');
    expect(await root.locator('section[id]').evaluateAll((all) => all.map((s) => s.id))).toEqual(['overview', 'gallery', 'plan-your-stay']);
    const pictures = root.locator('#gallery img');
    await expect(pictures).toHaveCount(1);
    await expect(pictures.first()).toHaveAttribute('src', /pp-feature\.png$/);
    expect(await root.locator('#plan-your-stay h3').allInnerTexts()).toEqual(['Rooms']);
    await expect(root.locator('#plan-your-stay')).toContainText('Pproom only words');
    await nothingEmpty();
  });

  test('the old address /property/<slug>/ answers 200', async ({ request }) => {
    for (const url of ['/property/sl-pp-full/', '/property/sl-pp-bare/', '/?property=sl-pp-full']) {
      expect(await body(request, url), url).toContain('id="overview"');
    }
  });

  test('rich text fields keep their paragraphs and shortcodes run', async ({ page }) => {
    await page.goto('/property/sl-pp-full/');
    const about = page.locator(`${ROOT} #about`);
    expect(await about.locator('p').allInnerTexts()).toEqual(expect.arrayContaining(['Ppdesc para one', 'Ppdesc para two Ppshortcode ran']));
    await expect(about.locator('.sl-pp-sc')).toHaveText('Ppshortcode ran');
    await expect(about).not.toContainText('[sl_pp_shortcode]');
    // The short description (a plain text box) is not shown, as on live.
    await expect(about.locator('br')).toHaveCount(0);
  });

  test('booking link opens in a new tab', async ({ page }) => {
    await page.goto('/property/sl-pp-full/');
    const book = page.locator(`${ROOT} #overview a`, { hasText: 'Book now' });
    await expect(book).toHaveAttribute('href', 'https://example.com/book');
    await expect(book).toHaveAttribute('target', '_blank');
    await expect(book).toHaveAttribute('rel', /noopener/);
  });

  test('related properties are drawn once', async ({ request }) => {
    for (const on of [['single'], ['single', 'related']]) {
      await setSwitches(on);
      const page = await body(request, '/property/sl-pp-full/');
      expect((page.match(/class="sl-esf-related"/g) || []).length, on.join('+')).toBe(1);
      expect((page.match(/id="related"/g) || []).length, on.join('+')).toBe(1);
      expect((page.match(/People Also Like/g) || []).length, on.join('+')).toBe(1);
    }
  });

  test('the page has one main element', async ({ request }) => {
    // The test site's block theme.
    const block = await body(request, '/property/sl-pp-full/');
    expect((block.match(/<main[\s>]/g) || []).length).toBe(1);

    // A classic theme whose header opens the main element (like Enhance): the page goes inside it.
    const classic = await body(request, '/property/sl-pp-full/?sl_pp_classic=1');
    expect(classic).toContain('Classic header');
    expect((classic.match(/<main[\s>]/g) || []).length).toBe(1);
    expect(classic.indexOf('<main id="content" class="blueworx-main">')).toBeLessThan(classic.indexOf('id="overview"'));
    expect(classic.indexOf('id="related"')).toBeLessThan(classic.indexOf('</main>'));

    // A classic theme that leaves it to the page.
    const own = await body(request, '/property/sl-pp-full/?sl_pp_classic=1&sl_pp_nomain=1');
    expect((own.match(/<main[\s>]/g) || []).length).toBe(1);
    expect((own.match(/<\/main>/g) || []).length).toBe(1);
  });

  test('no PHP warnings', async ({ request }) => {
    for (const url of ['/property/sl-pp-full/', '/property/sl-pp-bare/', '/property/sl-pp-featured/', '/property/sl-pp-other/', '/property/sl-pp-full/?sl_pp_classic=1', '/property/sl-pp-bare/?sl_pp_classic=1&sl_pp_nomain=1']) {
      await body(request, url);
    }
  });

  test('the first gallery picture is preloaded, or the featured image when there is no gallery', async ({ request }) => {
    const full = await body(request, '/property/sl-pp-full/');
    const head = full.slice(0, full.indexOf('</head>'));
    expect(head).toMatch(/<link rel="preload" as="image" href="[^"]*\/pp-two\.png" fetchpriority="high">/);
    expect((head.match(/rel="preload" as="image"/g) || []).length).toBe(1);
    // The picture itself is fetched first too.
    const first = full.match(/<img[^>]*pp-two\.png[^>]*>/);
    expect(first).not.toBeNull();
    expect(first[0]).toContain('fetchpriority="high"');
    expect(first[0]).not.toContain('loading="lazy"');

    const featured = await body(request, '/property/sl-pp-featured/');
    expect(featured.slice(0, featured.indexOf('</head>'))).toMatch(/<link rel="preload" as="image" href="[^"]*\/pp-feature\.png" fetchpriority="high">/);
    const bare = await body(request, '/property/sl-pp-bare/');
    expect(bare).not.toContain('rel="preload" as="image"');
  });

  test('at 390px wide nothing is wider than the screen', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const page = await context.newPage();
    for (const url of ['/property/sl-pp-full/', '/property/sl-pp-full/?sl_pp_classic=1']) {
      await page.goto(url);
      await expect(page.locator(`${ROOT} #overview h1`)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), url).toBe(true);
      // Every section fits the screen (a carousel's later slides wait off to the side, inside its own clipped box).
      const wide = await page.locator(`${ROOT} section`).evaluateAll((all) => all.filter((s) => s.getBoundingClientRect().right > window.innerWidth + 1 || s.getBoundingClientRect().left < -1).map((s) => s.id));
      expect(wide, url).toEqual([]);
    }
    await context.close();
  });
});
