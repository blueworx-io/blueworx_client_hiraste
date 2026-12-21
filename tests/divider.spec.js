// The vertical divider: the Elementor global widget (template 446) is swapped for a plain CSS line.
//
// The test site has no Elementor, so each run adds a small set-up plugin of its own that plays Elementor's part:
// it asks the plugin's "should this widget be drawn" filter about stand-in widgets, and draws a stand-in picture
// (inside a stand-in wrapper) for each one the answer lets through.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const PHP_ERROR = /(Fatal error|Parse error|Warning:|Notice:|Deprecated:)/;
const MU_DIR = process.env.WP_MU_PLUGINS_DIR || path.join(__dirname, '..', '.wp-test', 'wp', 'wp-content', 'mu-plugins');
const MU_FILE = path.join(MU_DIR, 'sl-esf-test-divider.php');

const SET_UP = `<?php
add_action( 'template_redirect', function () {
	if ( empty( $_GET['sl_esf_divider_test'] ) ) {
		return;
	}
	// A stand-in for an Elementor widget: the template id is in its data (as for a global widget) or in its settings.
	$make = function ( $data_id, $settings_id ) {
		return new class( $data_id, $settings_id ) {
			public function __construct( private $d, private $s ) {}
			public function get_data( $key = null ) { return 'templateID' === $key ? $this->d : null; }
			public function get_settings( $key = null ) { return 'templateID' === $key ? $this->s : null; }
		};
	};
	$cases = [
		'data-446'     => $make( 446, null ),
		'settings-446' => $make( null, '446' ),
		'other'        => $make( 12, null ),
		'none'         => $make( null, null ),
	];
	?><!doctype html><html><head><?php wp_head(); ?></head><body>
	<?php foreach ( $cases as $name => $widget ) : ?>
		<section data-case="<?php echo esc_attr( $name ); ?>"><?php
			if ( apply_filters( 'elementor/frontend/widget/should_render', true, $widget ) ) {
				echo '<div class="elementor-element wrapper"><img class="original" src="x.png"></div>';
			}
		?></section>
	<?php endforeach; ?>
	<?php wp_footer(); ?></body></html><?php
	exit;
}, 1 );
`;

// The markup of one stand-in widget on the test page.
function caseHtml(body, name) {
  const start = body.indexOf(`<section data-case="${name}">`);
  expect(start, name).toBeGreaterThan(-1);
  return body.slice(start, body.indexOf("</section>", start));
}

test.describe.serial('Vertical divider as a CSS line', () => {
  test.beforeAll(() => {
    fs.mkdirSync(MU_DIR, { recursive: true });
    fs.writeFileSync(MU_FILE, SET_UP);
  });

  test.afterAll(() => {
    fs.rmSync(MU_FILE, { force: true });
  });

  test('the divider widget is swapped for the CSS line, with none of its wrapper; other widgets are left alone', async ({ request }) => {
    const response = await request.get('/?sl_esf_divider_test=1');
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).not.toMatch(PHP_ERROR);
    for (const name of ['data-446', 'settings-446']) {
      const section = caseHtml(body, name);
      expect(section, name).toContain('class="sl-esf-divider"');
      expect(section, name).not.toContain('<img');
      expect(section, name).not.toContain('elementor-element');
    }
    for (const name of ['other', 'none']) {
      const section = caseHtml(body, name);
      expect(section, name).toContain('<img class="original"');
      expect(section, name).not.toContain('sl-esf-divider');
    }
  });

  test('the line is a plain orange CSS line, centred, with no picture', async ({ page }) => {
    await page.goto('/?sl_esf_divider_test=1');
    const line = page.locator('[data-case="data-446"] .sl-esf-divider');
    await expect(line).toHaveCount(1);
    const style = await line.evaluate((el) => {
      const c = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      return { bg: c.backgroundColor, image: c.backgroundImage, w: box.width, h: box.height, centre: box.left + box.width / 2, view: window.innerWidth / 2 };
    });
    expect(style.bg).toBe('rgb(231, 163, 73)');
    expect(style.image).toBe('none');
    expect(style.w).toBe(2);
    expect(style.h).toBe(160);
    expect(Math.abs(style.centre - style.view)).toBeLessThan(1);
  });

  test('the line is shorter on small screens, like the section blocks', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/?sl_esf_divider_test=1');
    expect((await page.locator('[data-case="data-446"] .sl-esf-divider').boundingBox()).height).toBe(100);
    await page.setViewportSize({ width: 400, height: 900 });
    expect((await page.locator('[data-case="data-446"] .sl-esf-divider').boundingBox()).height).toBe(64);
  });
});
