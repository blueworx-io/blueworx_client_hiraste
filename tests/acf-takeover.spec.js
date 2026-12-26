// While ACF is on, the plugin's own copies of the category, profile and edit screens stay out of the way; when it is
// off they are there. A tiny set-up plugin stands in for ACF by defining a class called ACF, and is always taken
// away again. Also checks the Custom Fields box is gone, a link written to a picture field is kept, and a category
// added without a reload does not carry the last picture over.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const ACF_FILE = path.join(MU_DIR, 'sl-esf-test-acf-stand-in.php');
const TOOL_FILE = path.join(MU_DIR, 'sl-esf-test-acf-takeover-tool.php');

const ACF_STAND_IN = '<?php\nclass ACF {}\n';

// Writes values to the user's picture field and reads back the stored rows.
const TOOL = `<?php
add_action( 'init', function () {
	if ( ! isset( $_GET['sl_esf_tool'] ) || ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$id = get_current_user_id();
	$out = [];
	foreach ( [ 'https://example.com/a.jpg', '12', '', 'abc' ] as $value ) {
		update_user_meta( $id, 'profile_image', $value );
		$out[] = get_user_meta( $id, 'profile_image', true );
	}
	delete_user_meta( $id, 'profile_image' );
	exit( wp_json_encode( $out ) );
}, 200 );
`;

test.describe('ACF takeover', () => {
  let admin;
  let headers;
  let propertyId;
  const termIds = [];

  const removeStandIn = () => fs.rmSync(ACF_FILE, { force: true });

  test.beforeAll(async ({ browser }) => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    removeStandIn();
    fs.writeFileSync(TOOL_FILE, TOOL);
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
    const response = await admin.request.post('/wp-json/wp/v2/property', { headers, data: { title: 'ACF takeover villa', status: 'publish' } });
    expect(response.status()).toBe(201);
    propertyId = (await response.json()).id;
  });

  test.afterAll(async () => {
    removeStandIn();
    fs.rmSync(TOOL_FILE, { force: true });
    if (admin) {
      await admin.request.delete(`/wp-json/wp/v2/property/${propertyId}?force=true`, { headers });
      for (const id of termIds) {
        await admin.request.delete(`/wp-json/wp/v2/collections/${id}?force=true`, { headers });
      }
      await admin.close();
    }
  });

  // What the screens show, with or without ACF.
  async function look() {
    const page = await admin.newPage();
    const seen = {};
    await page.goto('/wp-admin/edit-tags.php?taxonomy=collections');
    seen.termAdd = await page.locator('#addtag [name="sl_esf_term[short_description]"]').count();
    await page.goto('/wp-admin/profile.php');
    seen.profile = await page.locator('[name="sl_esf_user[contact_number]"]').count();
    await page.goto('/wp-admin/edit.php?post_type=property');
    seen.editLink = await page.locator(`#post-${propertyId} a.row-title`).getAttribute('href');
    seen.imageAndStatus = await page.locator(`#post-${propertyId} .sl_esf_wordpress_screen`).count();
    await page.goto(`/wp-admin/admin.php?page=hiraste-property&id=${propertyId}`);
    seen.editorOpens = await page.locator('#bw-page-editor').count();
    await page.close();
    return seen;
  }

  test('without ACF the plugin shows its fields and Edit links', async () => {
    const seen = await look();
    expect(seen.termAdd).toBe(1);
    expect(seen.profile).toBe(1);
    expect(seen.editLink).toContain(`page=hiraste-property&id=${propertyId}`);
    expect(seen.imageAndStatus).toBe(1);
    expect(seen.editorOpens).toBe(1);
  });

  test('with ACF on, those fields, links and the editor are not there', async () => {
    fs.writeFileSync(ACF_FILE, ACF_STAND_IN);
    try {
      const seen = await look();
      expect(seen.termAdd).toBe(0);
      expect(seen.profile).toBe(0);
      expect(seen.editLink).toContain(`post.php?post=${propertyId}&action=edit`);
      expect(seen.imageAndStatus).toBe(0);
      expect(seen.editorOpens).toBe(0);
    } finally {
      removeStandIn();
    }
  });

  test('the Custom Fields box is not on property, unit or review screens', async () => {
    const page = await admin.newPage();
    await page.goto(`/wp-admin/post.php?post=${propertyId}&action=edit`);
    await expect(page.locator('#titlediv, #title')).not.toHaveCount(0);
    await expect(page.locator('#postcustom')).toHaveCount(0);
    for (const type of ['unit', 'review']) {
      await page.goto(`/wp-admin/post-new.php?post_type=${type}`);
      await expect(page.locator('#title')).toBeVisible();
      await expect(page.locator('#postcustom'), type).toHaveCount(0);
    }
    await page.close();
  });

  test('a link written to the picture field is kept, and a number is stored as an ID string', async () => {
    const out = await (await admin.request.get('/?sl_esf_tool=1')).json();
    expect(out).toEqual(['https://example.com/a.jpg', '12', '', 'abc']);
  });

  test('a category added without a reload does not carry the last picture over', async () => {
    const page = await admin.newPage();
    await page.goto('/wp-admin/edit-tags.php?taxonomy=collections');
    const hidden = page.locator('#addtag input[name="sl_esf_term[featured_image]"]');
    // Stand in for choosing a picture from the media library.
    await hidden.evaluate((el) => { el.value = '5'; });
    await page.fill('#tag-name', `ACF takeover collection ${Date.now()}`);
    await page.locator('#addtag #submit').click();
    await expect(page.locator('#ajax-response .notice-success, #the-list tr').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#tag-name')).toHaveValue('');
    await expect(hidden).toHaveValue('');
    const created = await (await admin.request.get('/wp-json/wp/v2/collections?search=ACF+takeover+collection&context=edit', { headers })).json();
    created.forEach((term) => termIds.push(term.id));
    await page.close();
  });
});
