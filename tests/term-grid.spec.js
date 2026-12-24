// The destinations and collections block (no Elementor): a grid with Load More, or a carousel.
//
// The test site has no Hiraste content, so each run adds a small set-up plugin of its own (the "property" post type,
// the destinations and collections taxonomies, a picture, some terms with the saved order, and pages holding the
// block) and takes it away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-term-grid-set-up.php');

const SET_UP = `<?php
add_action( 'init', function () {
	if ( ! post_type_exists( 'property' ) ) {
		register_post_type( 'property', [ 'public' => true, 'label' => 'Properties', 'has_archive' => true, 'rewrite' => [ 'slug' => 'property' ] ] );
	}
	foreach ( [ 'destinations', 'collections' ] as $tax ) {
		if ( ! taxonomy_exists( $tax ) ) {
			register_taxonomy( $tax, 'property', [ 'public' => true, 'label' => $tax, 'rewrite' => [ 'slug' => $tax ] ] );
		}
	}

	$dests = [ 'Tgd Zulu' => 1, 'Tgd Alpha' => 2, 'Tgd Mike' => 3, 'Tgd Bravo' => 4, 'Tgd Echo' => 5, 'Tgd Delta' => 6, 'Tgd Charlie' => 7 ];
	$colls = [ 'Tgc One' => 1, 'Tgc Two' => 2, 'Tgc Three' => 3, 'Tgc Empty' => 4 ];

	if ( isset( $_GET['sl_esf_tg_cleanup'] ) ) {
		foreach ( get_posts( [ 'post_type' => [ 'property', 'page', 'attachment' ], 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_sl_esf_tg_fixture', 'meta_value' => '1' ] ) as $old ) {
			wp_delete_post( $old->ID, true );
		}
		foreach ( [ 'destinations' => $dests, 'collections' => $colls ] as $tax => $names ) {
			foreach ( array_keys( $names ) as $name ) {
				$term = get_term_by( 'name', $name, $tax );
				if ( $term && get_term_meta( $term->term_id, '_sl_esf_tg_fixture', true ) ) {
					wp_delete_term( $term->term_id, $tax );
				}
			}
		}
		delete_option( 'sl_esf_tg_set_up_done' );
		exit( 'cleaned' );
	}

	if ( 'v1' === get_option( 'sl_esf_tg_set_up_done' ) ) {
		return;
	}
	update_option( 'sl_esf_tg_set_up_done', 'v1' );

	$picture = wp_insert_attachment( [ 'post_title' => 'Tg picture', 'post_mime_type' => 'image/png', 'post_status' => 'inherit', 'guid' => home_url( '/tg-picture.png' ) ] );
	update_post_meta( $picture, '_wp_attached_file', 'tg-picture.png' );
	update_post_meta( $picture, '_sl_esf_tg_fixture', '1' );

	$property = wp_insert_post( [ 'post_type' => 'property', 'post_status' => 'publish', 'post_title' => 'tg-property', 'meta_input' => [ '_sl_esf_tg_fixture' => '1' ] ] );
	foreach ( [ 'destinations' => $dests, 'collections' => $colls ] as $tax => $names ) {
		foreach ( $names as $name => $order ) {
			$made = wp_insert_term( $name, $tax );
			if ( is_wp_error( $made ) ) {
				continue;
			}
			add_term_meta( $made['term_id'], '_sl_esf_tg_fixture', '1', true );
			add_term_meta( $made['term_id'], 'sl_esf_term_order', $order, true );
			add_term_meta( $made['term_id'], 'featured_image', (string) $picture, true );
			add_term_meta( $made['term_id'], 'short_description', 'About ' . $name, true );
			if ( 'Tgc Empty' !== $name ) {
				wp_set_object_terms( $property, $name, $tax, true );
			}
		}
	}

	$page = function ( $slug, $content ) {
		wp_insert_post( [ 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => $slug, 'post_name' => $slug, 'post_content' => $content, 'meta_input' => [ '_sl_esf_tg_fixture' => '1' ] ] );
	};
	$page( 'tg-grid', '<!-- wp:hiraste/term-grid /-->' );
	$page( 'tg-collections', '<!-- wp:hiraste/term-grid {"taxonomy":"collections","buttonLabel":"see it","showDescription":false} /-->' );
	$page( 'tg-more', '<!-- wp:hiraste/term-grid {"count":5} /-->' );
	$page( 'tg-two', '<!-- wp:hiraste/term-grid {"layout":"carousel","columns":2} /--><!-- wp:hiraste/term-grid {"layout":"carousel","taxonomy":"collections","columns":2} /-->' );
	$page( 'tg-auto', '<!-- wp:hiraste/term-grid {"layout":"carousel","columns":2,"autoplay":1} /-->' );
}, 20 );
`;

const transform = (page) => page.locator('[data-sl-esf-carousel-track]').first().evaluate((t) => t.style.transform);

test.describe.serial('Destinations and collections block', () => {
  test.beforeAll(async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
    // The first request makes the terms, picture, property and pages.
    await request.get('/', { timeout: 90_000 });
  });

  test.afterAll(async ({ request }) => {
    await request.get('/?sl_esf_tg_cleanup=1', { timeout: 60_000 });
    fs.rmSync(MU_FILE, { force: true });
  });

  test('destinations grid shows each destination that has properties', async ({ page }) => {
    await page.goto('/?pagename=tg-grid');
    const cards = page.locator('.sl-esf-term-card', { hasText: /Tgd / });
    await expect(cards).toHaveCount(7);
    const first = cards.filter({ hasText: 'Tgd Zulu' });
    await expect(first.locator('img.sl-esf-term-card__image')).toHaveAttribute('src', /tg-picture\.png/);
    await expect(first.locator('.sl-esf-term-card__title a')).toHaveAttribute('href', /destinations\/tgd-zulu/);
    await expect(first.locator('.sl-esf-term-card__description')).toHaveText('About Tgd Zulu');
    const button = first.locator('a.sl-esf-term-card__button');
    await expect(button).toHaveText('find out more');
    await expect(button).toHaveAttribute('href', /destinations\/tgd-zulu/);
    await expect(page.locator('[data-sl-esf-load-more]')).toHaveCount(0);
    expect(await page.content()).not.toMatch(PHP_ERROR);
  });

  test('an empty collection is hidden', async ({ page }) => {
    await page.goto('/?pagename=tg-collections');
    expect(await page.locator('.sl-esf-term-card__title').allTextContents()).toEqual(['Tgc One', 'Tgc Two', 'Tgc Three']);
    await expect(page.locator('.sl-esf-term-card__description')).toHaveCount(0);
    await expect(page.locator('.sl-esf-term-card__button').first()).toHaveText('see it');
  });

  test('cards follow the saved order', async ({ page }) => {
    await page.goto('/?pagename=tg-grid');
    // The site's own destinations (no saved order) come after the ones that have one.
    const titles = await page.locator('.sl-esf-term-card__title').allTextContents();
    expect(titles.slice(0, 7)).toEqual(['Tgd Zulu', 'Tgd Alpha', 'Tgd Mike', 'Tgd Bravo', 'Tgd Echo', 'Tgd Delta', 'Tgd Charlie']);
  });

  test('grid of 5 shows Load More, which shows the rest', async ({ page }) => {
    await page.goto('/?pagename=tg-more');
    const cards = page.locator('.sl-esf-property-list__item');
    const total = await cards.count();
    expect(total).toBeGreaterThanOrEqual(7);
    await expect(page.locator('.sl-esf-property-list__item:visible')).toHaveCount(5);
    const more = page.locator('[data-sl-esf-load-more]');
    await expect(more).toHaveText('Load More');
    await more.click();
    await expect(page.locator('.sl-esf-property-list__item:visible')).toHaveCount(total);
    await expect(more).toHaveCount(0);
  });

  test('two carousels on one page scroll on their own', async ({ page }) => {
    await page.goto('/?pagename=tg-two');
    const roots = page.locator('[data-sl-esf-carousel]');
    await expect(roots).toHaveCount(2);
    for (const i of [0, 1]) {
      const root = roots.nth(i);
      await expect(root).toHaveAttribute('data-sl-esf-carousel-ready', '1');
      const track = root.locator('[data-sl-esf-carousel-track]');
      const before = await track.evaluate((t) => t.style.transform);
      await root.locator('[data-sl-esf-carousel-next]').click();
      await expect.poll(() => track.evaluate((t) => t.style.transform)).not.toBe(before);
    }
    // Each carousel has its own state: moving the first leaves the second where it was.
    const second = roots.nth(1).locator('[data-sl-esf-carousel-track]');
    const mark = await second.evaluate((t) => t.style.transform);
    await roots.nth(0).locator('[data-sl-esf-carousel-prev]').click();
    expect(await second.evaluate((t) => t.style.transform)).toBe(mark);
  });

  test('autoplay moves the carousel and stops on hover', async ({ page }) => {
    await page.goto('/?pagename=tg-auto');
    const root = page.locator('[data-sl-esf-carousel]');
    await expect(root).toHaveAttribute('data-sl-esf-carousel-autoplay', '1');
    const start = await transform(page);
    await expect.poll(() => transform(page), { timeout: 5000 }).not.toBe(start);
    await root.hover();
    const held = await transform(page);
    await page.waitForTimeout(2500);
    expect(await transform(page)).toBe(held);
    // Moving away lets it carry on.
    await page.mouse.move(0, 0);
    await expect.poll(() => transform(page), { timeout: 5000 }).not.toBe(held);
  });

  test('reduced motion stops autoplay', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?pagename=tg-auto');
    await expect(page.locator('[data-sl-esf-carousel]')).toHaveAttribute('data-sl-esf-carousel-ready', '1');
    const start = await transform(page);
    await page.waitForTimeout(2500);
    expect(await transform(page)).toBe(start);
  });
});
