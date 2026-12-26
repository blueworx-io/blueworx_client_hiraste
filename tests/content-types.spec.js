// The property, unit and review types and their categories, registered by the plugin so ACF can come off.
// The test site has no ACF, so a small set-up plugin stands in for it in the "stands aside" test and is taken away again.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-content-types-set-up.php');

// What ACF does: registers "property" itself, earlier than the plugin does.
const ACF_STAND_IN = `<?php
add_action( 'init', function () {
	register_post_type( 'property', [ 'public' => true, 'show_in_rest' => true, 'label' => 'ACF Properties', 'has_archive' => 'properties', 'rewrite' => [ 'slug' => 'acf-property' ], 'supports' => [ 'title' ] ] );
} );
// ACF stores its own addresses itself, whether or not this plugin refreshes them.
add_action( 'init', function () {
	if ( false === strpos( (string) wp_json_encode( get_option( 'rewrite_rules' ) ), 'acf-property' ) ) {
		flush_rewrite_rules( false );
	}
}, 100 );
`;

const made = { posts: [], terms: [] };

test.describe.serial('Property, unit and review types', () => {
  let admin;
  let headers;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/wp-login.php', { timeout: 60_000 });
    await page.fill('#user_login', ADMIN_USER);
    await page.fill('#user_pass', ADMIN_PASS);
    await page.click('#wp-submit');
    await page.waitForURL(/wp-admin/, { waitUntil: 'commit', timeout: 60_000 });
    const nonce = await (await context.request.get('/wp-admin/admin-ajax.php?action=rest-nonce')).text();
    admin = context;
    headers = { 'X-WP-Nonce': nonce };
  });

  test.afterAll(async () => {
    fs.rmSync(MU_FILE, { force: true });
    for (const [rest, id] of made.posts) {
      await admin.request.delete(`/wp-json/wp/v2/${rest}/${id}?force=true`, { headers });
    }
    for (const [rest, id] of made.terms) {
      await admin.request.delete(`/wp-json/wp/v2/${rest}/${id}?force=true`, { headers });
    }
    await admin?.close();
  });

  async function make(rest, data) {
    const response = await admin.request.post(`/wp-json/wp/v2/${rest}`, { headers, data });
    expect(response.status(), rest).toBe(201);
    const body = await response.json();
    made[rest in { property: 1, unit: 1, review: 1 } ? 'posts' : 'terms'].push([rest, body.id]);
    return body;
  }

  test("registers the six with ACF's settings", async ({ request }) => {
    const property = await (await admin.request.get('/wp-json/wp/v2/types/property?context=edit', { headers })).json();
    expect((await request.get('/properties/')).status()).toBe(200);
    expect(property.rest_base).toBe('property');
    expect(property.name).toBe('Properties');
    expect(property.taxonomies.sort()).toEqual(['amenities', 'collections', 'destinations']);
    for (const feature of ['title', 'thumbnail', 'custom-fields']) {
      expect(property.supports[feature], feature).toBeTruthy();
    }
    for (const slug of ['unit', 'review']) {
      const type = await (await admin.request.get(`/wp-json/wp/v2/types/${slug}?context=edit`, { headers })).json();
      expect((await request.get(`/${slug}s/`)).status(), slug).toBe(404);
      expect(type.rest_base, slug).toBe(slug);
      expect(type.supports['custom-fields'], slug).toBeTruthy();
    }
    const amenities = await (await request.get('/wp-json/wp/v2/taxonomies/amenities')).json();
    expect(amenities.types.sort()).toEqual(['property', 'unit']);
    expect(amenities.hierarchical).toBe(false);
    for (const slug of ['collections', 'destinations']) {
      const tax = await (await request.get(`/wp-json/wp/v2/taxonomies/${slug}`)).json();
      expect(tax.types, slug).toEqual(['property']);
      expect(tax.rest_base, slug).toBe(slug);
    }
  });

  test('keeps every old address', async ({ request }) => {
    const collection = await make('collections', { name: 'Seaside Test', slug: 'seaside-test' });
    const destination = await make('destinations', { name: 'Place Test', slug: 'place-test' });
    const amenity = await make('amenities', { name: 'Pool Test', slug: 'pool-test' });
    await make('property', { title: 'Villa 1', slug: 'villa-1', status: 'publish', collections: [collection.id], destinations: [destination.id], amenities: [amenity.id] });
    await make('unit', { title: 'Unit Test', slug: 'unit-test', status: 'publish' });
    await make('review', { title: 'Review Test', slug: 'review-test', status: 'publish' });
    // The new rules are in place on the very next request after the first one registered them.
    for (const url of ['/property/villa-1/', '/properties/', '/unit/unit-test/', '/review/review-test/', '/collection/seaside-test/', '/destinations/place-test/', '/amenities/pool-test/']) {
      const response = await request.get(url);
      expect(response.status(), url).toBe(200);
    }
  });

  test('stands aside while ACF registers them', async ({ request }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, ACF_STAND_IN);
    const property = await (await request.get('/wp-json/wp/v2/types/property')).json();
    expect(property.name).toBe('ACF Properties');
    // ACF's addresses are the ones stored now.
    expect((await request.get('/acf-property/villa-1/')).status()).toBe(200);
  });

  test('refreshes addresses on takeover', async ({ request }) => {
    fs.rmSync(MU_FILE, { force: true });
    const response = await request.get('/property/villa-1/', { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    const property = await (await request.get('/wp-json/wp/v2/types/property')).json();
    expect(property.name).toBe('Properties');
  });
});
