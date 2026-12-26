// The property section blocks (no Elementor): amenities, units and reviews.
//
// The test site has no Elementor and no Hiraste properties, so each run adds a small set-up plugin of its own
// (the "property" post type, an "amenities" taxonomy with a few terms, one picture and some properties holding the
// block) and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-property-sections-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	register_taxonomy( 'amenities', 'property', [ 'public' => true, 'label' => 'Amenities' ] );
	foreach ( [ 'unit', 'review' ] as $type ) {
		if ( ! post_type_exists( $type ) ) {
			register_post_type( $type, [ 'public' => true, 'label' => $type, 'supports' => [ 'title', 'thumbnail' ] ] );
		}
	}

	$names = [ 'Secpool', 'secbarn', 'Secsauna', 'Secgarden', 'Secnone', 'Secsvg' ];

	if ( isset( $_GET['sl_esf_ps_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'unit', 'review', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_ps_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( $names as $name ) {
			$term = get_term_by( 'name', $name, 'amenities' );
			if ( $term && get_term_meta( $term->term_id, '_sl_esf_ps_fixture', true ) ) {
				wp_delete_term( $term->term_id, 'amenities' );
			}
		}
		delete_option( 'sl_esf_ps_set_up_done' );
		exit( 'cleaned' );
	}

	if ( 'v3' === get_option( 'sl_esf_ps_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_ps_set_up_done', 'v3' );

	// An SVG icon that also has a made-up small size, as the media library records for Hiraste's icons.
	$svg = wp_insert_attachment( [ 'post_title' => 'Sec icon', 'post_mime_type' => 'image/svg+xml', 'post_status' => 'inherit', 'guid' => home_url( '/sec-icon.svg' ) ] );
	update_post_meta( $svg, '_wp_attached_file', 'sec-icon.svg' );
	update_post_meta( $svg, '_sl_esf_ps_fixture', '1' );
	wp_update_attachment_metadata( $svg, [ 'width' => 300, 'height' => 300, 'file' => 'sec-icon.svg', 'sizes' => [ 'thumbnail' => [ 'file' => 'sec-icon-150x150.svg', 'width' => 150, 'height' => 150, 'mime-type' => 'image/svg+xml' ] ] ] );

	$picture = wp_insert_attachment( [ 'post_title' => 'Sec picture', 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/sec-picture.png' ) ] );
	update_post_meta( $picture, '_wp_attached_file', 'sec-picture.png' );
	update_post_meta( $picture, '_sl_esf_ps_fixture', '1' );
	update_post_meta( $picture, '_wp_attachment_image_alt', 'A sunny pool' );

	$ids = [];
	foreach ( $names as $name ) {
		$made = wp_insert_term( $name, 'amenities' );
		if ( is_wp_error( $made ) ) {
			continue;
		}
		$ids[ $name ] = $made['term_id'];
		add_term_meta( $made['term_id'], '_sl_esf_ps_fixture', '1', true );
		if ( 'Secsvg' === $name ) {
			add_term_meta( $made['term_id'], 'featured_image', (string) $svg, true );
		} elseif ( 'Secnone' !== $name ) {
			add_term_meta( $made['term_id'], 'featured_image', (string) $picture, true );
		}
	}
	$make = function ( $slug, $content, $terms ) {
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => $slug, 'post_name' => $slug, 'post_content' => $content, 'meta_input' => [ '_sl_esf_ps_fixture' => '1' ] ] );
		if ( $terms ) {
			wp_set_object_terms( $id, $terms, 'amenities' );
		}
	};
	$all = [ 'Secpool', 'secbarn', 'Secsauna', 'Secgarden' ];
	$make( 'sl-ps-all', '<!-- wp:hiraste/property-amenities /-->', $all );
	$make( 'sl-ps-limit', '<!-- wp:hiraste/property-amenities {"limit":2,"columns":2,"moreLink":"#amenities","moreLabel":"see all"} /-->', $all );
	$make( 'sl-ps-none', '<!-- wp:hiraste/property-amenities /-->', [] );
	$unit = function ( $title, $status, $guests, $bedrooms, $bathrooms ) use ( $picture ) {
		$id = wp_insert_post( [ 'post_type' => 'unit', 'post_status' => $status, 'post_title' => $title, 'meta_input' => [ '_sl_esf_ps_fixture' => '1', 'total_guests' => $guests, 'total_bedrooms' => $bedrooms, 'total_bathrooms' => $bathrooms ] ] );
		set_post_thumbnail( $id, $picture );
		return (string) $id;
	};
	// A unit belongs to one property, so each property gets its own set.
	$unit_set = function () use ( $unit ) {
		return [
			$unit( 'Secunit Beta', 'publish', '6', '', '2' ),
			$unit( 'Secunit Alpha', 'publish', '4', '2', '1' ),
			$unit( 'Secunit Draft', 'draft', '2', '1', '1' ),
			$unit( 'Secunit Delta', 'publish', '0', '0', '1' ),
			$unit( 'Secunit Echo', 'publish', '2', '1', '1' ),
		];
	};
	$review = function ( $title, $copy ) {
		return (string) wp_insert_post( [ 'post_type' => 'review', 'post_status' => 'publish', 'post_title' => $title, 'meta_input' => [ '_sl_esf_ps_fixture' => '1', 'review_copy' => $copy ] ] );
	};
	$r_one = $review( 'Secreviewer One', "Lovely stay\nSecond line" );
	$r_two = $review( 'Secreviewer Two', '<b>bold</b> <script>window.slEsfPsXss=1</script>' );

	$linked = function ( $slug, $content, $has_units ) use ( $unit_set, $r_one, $r_two ) {
		$id = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => $slug, 'post_name' => $slug, 'post_content' => $content, 'meta_input' => [
			'_sl_esf_ps_fixture' => '1',
			'property_has_units' => $has_units,
			'select_units' => $unit_set(),
			'property_has_reviews' => 'Yes',
			'select_reviews' => [ $r_one, $r_two ],
		] ] );
	};
	$linked( 'sl-ps-units', '<!-- wp:hiraste/property-units /--><!-- wp:hiraste/property-reviews /-->', 'Yes' );
	$linked( 'sl-ps-nounits', '<!-- wp:hiraste/property-units /-->', 'No' );
	$linked( 'sl-ps-carousel', '<!-- wp:hiraste/property-units {"layout":"carousel","columns":2} /-->', 'Yes' );
	$make( 'sl-ps-nopic', '<!-- wp:hiraste/property-amenities /-->', [ 'Secnone', 'Secpool' ] );
	$make( 'sl-ps-svg', '<!-- wp:hiraste/property-amenities /-->', [ 'Secsvg' ] );
}, 20 );
`;

test.describe.serial('Property section blocks', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the terms, picture and properties.
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_ps_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('amenities lists every term by name with its picture', async ({ page }) => {
    await page.goto('/?property=sl-ps-all');
    const items = page.locator('.sl-esf-amenities__item');
    await expect(items).toHaveCount(4);
    // Sorted by name, ignoring case.
    expect(await items.locator('.sl-esf-amenities__name').allTextContents()).toEqual(['secbarn', 'Secgarden', 'Secpool', 'Secsauna']);
    const images = page.locator('.sl-esf-amenities__item img');
    await expect(images).toHaveCount(4);
    await expect(images.first()).toHaveAttribute('alt', '');
    await expect(images.first()).toHaveAttribute('src', /sec-picture\.png/);
    // No "see more" link when nothing is hidden.
    await expect(page.locator('.sl-esf-amenities__more')).toHaveCount(0);
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  test('limit shows the first N and a see more link to the anchor', async ({ page }) => {
    await page.goto('/?property=sl-ps-limit');
    await expect(page.locator('.sl-esf-amenities__item')).toHaveCount(2);
    expect(await page.locator('.sl-esf-amenities__name').allTextContents()).toEqual(['secbarn', 'Secgarden']);
    const more = page.locator('.sl-esf-amenities__more a');
    await expect(more).toHaveText('see all');
    await expect(more).toHaveAttribute('href', '#amenities');
    await expect(page.locator('.sl-esf-amenities')).toHaveAttribute('style', /--sl-esf-amenities-columns:2/);
  });

  test('a property with no amenities draws nothing', async ({ page }) => {
    await page.goto('/?property=sl-ps-none');
    await expect(page.locator('.sl-esf-amenities')).toHaveCount(0);
  });

  test('an amenity with no picture still shows its name', async ({ page }) => {
    await page.goto('/?property=sl-ps-nopic');
    const items = page.locator('.sl-esf-amenities__item');
    await expect(items).toHaveCount(2);
    const bare = items.filter({ hasText: 'Secnone' });
    await expect(bare).toHaveCount(1);
    await expect(bare.locator('img')).toHaveCount(0);
    await expect(items.filter({ hasText: 'Secpool' }).locator('img')).toHaveCount(1);
  });

  test('an SVG icon is drawn from its own file, not a resized copy', async ({ page }) => {
    // Resized copies of SVGs do not exist (the image service builds a broken address for them).
    await page.goto('/?property=sl-ps-svg');
    const img = page.locator('.sl-esf-amenities__item img');
    await expect(img).toHaveCount(1);
    await expect(img).toHaveAttribute('src', /\/sec-icon\.svg$/);
  });

  test('units appear in the order they were linked', async ({ page }) => {
    await page.goto('/?property=sl-ps-units');
    expect(await page.locator('.sl-esf-unit-card__title').allTextContents()).toEqual(['Secunit Beta', 'Secunit Alpha', 'Secunit Delta', 'Secunit Echo']);
  });

  test('a draft unit is left out', async ({ page }) => {
    await page.goto('/?property=sl-ps-units');
    await expect(page.locator('.sl-esf-unit-card', { hasText: 'Secunit Draft' })).toHaveCount(0);
  });

  test('unit card shows sleeps, bedrooms and bathrooms', async ({ page }) => {
    await page.goto('/?property=sl-ps-units');
    const alpha = page.locator('.sl-esf-unit-card', { hasText: 'Secunit Alpha' });
    expect(await alpha.locator('.sl-esf-unit-card__fact').allTextContents()).toEqual(['Sleeps 4', '2 Bedrooms', '1 Bathrooms']);
    // A fact with no value is left out.
    const beta = page.locator('.sl-esf-unit-card', { hasText: 'Secunit Beta' });
    expect(await beta.locator('.sl-esf-unit-card__fact').allTextContents()).toEqual(['Sleeps 6', '2 Bathrooms']);
    // A fact of 0 is left out too.
    const delta = page.locator('.sl-esf-unit-card', { hasText: 'Secunit Delta' });
    expect(await delta.locator('.sl-esf-unit-card__fact').allTextContents()).toEqual(['1 Bathrooms']);
    // The picture and title sit in one button that the details dialog listens for.
    const open = alpha.locator('button.sl-esf-unit-card__open[data-sl-esf-unit]');
    await expect(open).toHaveAttribute('type', 'button');
    await expect(open.locator('img')).toHaveCount(1);
    // The picture is decoration, so the button is named by the title alone.
    await expect(open.locator('img')).toHaveAttribute('alt', '');
    await expect(open).toHaveAccessibleName('Secunit Alpha');
    await expect(open.locator('.sl-esf-unit-card__title')).toHaveText('Secunit Alpha');
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  test('review card shows the words and the name', async ({ page }) => {
    await page.goto('/?property=sl-ps-units');
    const card = page.locator('.sl-esf-review-card', { hasText: 'Secreviewer One' });
    await expect(card.locator('.sl-esf-review-card__copy')).toContainText('Lovely stay');
    await expect(card.locator('.sl-esf-review-card__copy br')).toHaveCount(1);
    await expect(card.locator('.sl-esf-review-card__name')).toHaveText('Secreviewer One');
    // The words come before the name.
    expect(await card.innerText()).toMatch(/Lovely stay[\s\S]*Secreviewer One/);
  });

  test('has_units set to No hides the units', async ({ page }) => {
    await page.goto('/?property=sl-ps-nounits');
    await expect(page.locator('.sl-esf-unit-card')).toHaveCount(0);
    await expect(page.locator('.sl-esf-property-list')).toHaveCount(0);
  });

  test('carousel layout scrolls with the arrows and needs no Elementor', async ({ page }) => {
    await page.goto('/?property=sl-ps-carousel');
    const root = page.locator('[data-sl-esf-carousel]');
    await expect(root).toHaveAttribute('data-sl-esf-carousel-ready', '1');
    await expect(root.locator('.sl-esf-related-carousel__arrow svg')).toHaveCount(2);
    await expect(root.locator('[class*="eicon"], .elementor-swiper-button')).toHaveCount(0);
    expect(await page.evaluate(() => typeof window.elementorFrontend)).toBe('undefined');
    const track = root.locator('[data-sl-esf-carousel-track]');
    const before = await track.evaluate((t) => t.style.transform);
    await root.locator('[data-sl-esf-carousel-next]').click();
    await expect.poll(() => track.evaluate((t) => t.style.transform)).not.toBe(before);
    await root.locator('[data-sl-esf-carousel-prev]').click();
    await expect.poll(() => track.evaluate((t) => t.style.transform)).toBe(before);
  });

  test('a units carousel carries the autoplay attribute and stops under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?property=sl-ps-carousel');
    const root = page.locator('[data-sl-esf-carousel]');
    await expect(root).toHaveAttribute('data-sl-esf-carousel-autoplay', '4');
    await expect(root).toHaveAttribute('data-sl-esf-carousel-ready', '1');
    const track = root.locator('[data-sl-esf-carousel-track]');
    const before = await track.evaluate((t) => t.style.transform);
    await page.waitForTimeout(4800);
    expect(await track.evaluate((t) => t.style.transform)).toBe(before);
  });

  test('a review with HTML in its words shows it as text', async ({ page }) => {
    await page.goto('/?property=sl-ps-units');
    const card = page.locator('.sl-esf-review-card', { hasText: 'Secreviewer Two' });
    await expect(card.locator('b')).toHaveCount(0);
    await expect(card.locator('.sl-esf-review-card__copy')).toContainText('<b>bold</b>');
    expect(await page.evaluate(() => window.slEsfPsXss)).toBeUndefined();
  });
});
