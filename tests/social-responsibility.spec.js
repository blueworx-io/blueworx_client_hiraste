// The Social Responsibility page: a locked whole-page layout built from the plugin's section blocks.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const SHOTS = path.join(__dirname, '..', 'test-results', 'social-responsibility');

async function signIn(browser, user, pass) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/wp-login.php', { timeout: 60_000 });
  await page.fill('#user_login', user);
  await page.fill('#user_pass', pass);
  await page.click('#wp-submit');
  await page.waitForURL(/wp-admin/, { waitUntil: 'commit', timeout: 60_000 });
  const nonce = await (await context.request.get('/wp-admin/admin-ajax.php?action=rest-nonce')).text();
  return { context, page, headers: { 'X-WP-Nonce': nonce } };
}

test.describe.serial('Social Responsibility page', () => {
  let admin;
  let pageId;
  let blocksContent = '';

  test.beforeAll(async ({ browser }) => {
    fs.mkdirSync(SHOTS, { recursive: true });
    admin = await signIn(browser, ADMIN_USER, ADMIN_PASS);

    // The layout is offered as a block pattern.
    const patterns = await admin.context.request.get('/wp-json/wp/v2/block-patterns/patterns', { headers: admin.headers });
    expect(patterns.ok()).toBeTruthy();
    const pattern = (await patterns.json()).find((p) => p.name === 'hiraste/page-social-responsibility');
    expect(pattern, 'the layout is in the pattern inserter').toBeTruthy();
    blocksContent = pattern.content;

    // A new page made from it stays a draft.
    const made = await admin.context.request.post('/wp-json/wp/v2/pages', {
      headers: admin.headers,
      data: { title: 'Social Responsibility', status: 'draft', content: blocksContent },
    });
    expect(made.ok()).toBeTruthy();
    const body = await made.json();
    pageId = body.id;
    expect(body.status).toBe('draft');
  });

  test.afterAll(async () => {
    if (admin && pageId) {
      await admin.context.request.delete(`/wp-json/wp/v2/pages/${pageId}?force=true`, { headers: admin.headers });
    }
    if (admin) {
      await admin.context.close();
    }
  });

  const open = async () => {
    await admin.page.goto(`/?page_id=${pageId}&preview=true`, { waitUntil: 'load' });
    // Pictures load only as they near the screen, so ask for them all and wait.
    await admin.page.evaluate(async () => {
      document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
      await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; setTimeout(r, 40000); }))));
      window.scrollTo(0, 0);
    });
  };

  test('has the sections, words and headings from the design', async () => {
    await open();
    const p = admin.page;

    await expect(p.locator('h1')).toHaveCount(1);
    await expect(p.locator('.hiraste-sr h1')).toHaveText('Social Responsibility');
    await expect(p.locator('.hiraste-sr h2')).toHaveText([
      'Good stays should do good things.',
      'Supporting the people behind the places.',
      'Celebrating the places that make a stay special.',
      'Making better choices, one stay at a time.',
      'Hirasté is still growing, and we see that as an opportunity.',
    ]);
    await expect(p.locator('.hiraste-sr__eyebrow')).toHaveText([
      'People. Places. Planet.',
      'People',
      'Places',
      'Planet',
      'Looking ahead',
    ]);
    await expect(p.getByText('Our approach is centred on three things: People, Places and Planet.')).toBeVisible();
    await expect(p.getByText('The best places to visit are also the places worth looking after.')).toBeVisible();
    await expect(p.locator('.hiraste-sr-feature__list li')).toHaveCount(9);
    // One orange line before every section except the hero and the wide photo (the design has a gap there, no line).
    await expect(p.locator('.hiraste-sr__line')).toHaveCount(6);
    await expect(p.locator('.hiraste-sr-photo .hiraste-sr__line')).toHaveCount(0);
    // Every content picture has a description; the two card pictures are decoration, named by their link.
    const imgs = await p.locator('.hiraste-sr img').evaluateAll((list) => list.map((i) => i.getAttribute('alt')));
    expect(imgs).toHaveLength(7);
    imgs.slice(0, 5).forEach((alt) => expect(alt && alt.length).toBeGreaterThan(5));
    // Looking ahead: four paragraphs, the last one in the bold 20px lead style, then the sign-off, then the two cards (whole card is the link).
    await expect(p.locator('.hiraste-sr-intro').last().locator('.hiraste-sr-intro__text p')).toHaveCount(4);
    await expect(p.locator('.hiraste-sr-intro').last().locator('.hiraste-sr-intro__text p').last()).toHaveClass(/hiraste-sr__lead/);
    await expect(p.locator('.hiraste-sr-intro').last().locator('.hiraste-sr__lead')).toHaveText(/^Because we believe the best stays leave you with wonderful memories. And we.d like them to leave something positive behind, too.$/);
    await expect(p.locator('.hiraste-sr__signoff')).toHaveText('Emma and the Hirasté Team xx');
    await expect(p.getByRole('link', { name: 'Destinations' })).toHaveAttribute('href', '/destinations/');
    await expect(p.getByRole('link', { name: 'Collections' })).toHaveAttribute('href', '/collections/');
    // The layout saves picture paths, not full addresses; every one still loads from the plugin.
    expect(blocksContent).not.toContain('http');
    const loaded = await p.locator('.hiraste-sr img').evaluateAll((list) => list.map((i) => i.naturalWidth));
    loaded.forEach((w) => expect(w).toBeGreaterThan(0));
  });

  test('the theme title bar is hidden above the hero, and subheadings stay in sentence case under a theme heading rule', async () => {
    await open();
    const p = admin.page;
    await expect(p.locator('body')).toHaveClass(/hiraste-layout-page/);

    // The UiCore theme prints a title bar above the content and gives every h2 capitals. The test site's theme
    // is another one, so stand-ins for both are added, the heading rule written stronger than a plain class.
    await p.evaluate(() => {
      document.body.insertAdjacentHTML('afterbegin', '<div class="uicore-page-title" id="uicore-page-title"><h1>Social Responsibility</h1></div>');
      const style = document.createElement('style');
      style.textContent = 'body h2:not(.x):not(.y) { text-transform: uppercase; }';
      document.head.appendChild(style);
      // The site's Additional CSS draws a short orange line at the top of the content area.
      const stray = document.createElement('style');
      stray.textContent = '.content-area::before { content: ""; display: block; width: 2px; height: 115px; background: #e49e48; }';
      document.head.appendChild(stray);
      const area = document.createElement('div');
      area.className = 'content-area';
      area.id = 'stray-area';
      document.body.insertAdjacentElement('afterbegin', area);
    });
    await expect(p.locator('.uicore-page-title')).toBeHidden();
    expect(await p.locator('#stray-area').evaluate((e) => getComputedStyle(e, '::before').display)).toBe('none');
    const transforms = await p.locator('.hiraste-sr h2').evaluateAll((list) => list.map((e) => getComputedStyle(e).textTransform));
    expect(transforms.length).toBeGreaterThan(0);
    transforms.forEach((t) => expect(t).toBe('none'));
    // The orange labels stay in capitals.
    const eyebrow = await p.locator('.hiraste-sr__eyebrow').first().evaluate((e) => getComputedStyle(e).textTransform);
    expect(eyebrow).toBe('uppercase');

    // A page with no hero is not touched.
    const plain = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: 'Plain page', status: 'draft', content: '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' } });
    const plainId = (await plain.json()).id;
    try {
      await p.goto(`/?page_id=${plainId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('body')).not.toHaveClass(/hiraste-layout-page/);
    } finally {
      await admin.context.request.delete(`/wp-json/wp/v2/pages/${plainId}?force=true`, { headers: admin.headers });
    }
  });

  test('each screen size shows one main heading: the hero where it is shown, the theme title where it is hidden', async () => {
    // An editor can hide a block everywhere (WordPress 6.9+) or on some screen sizes only (7.0+). Whatever this
    // WordPress does with the setting, the theme's title must be on show exactly where the hero is not, so no screen
    // has two main headings or none. No WordPress version is looked up: the page itself shows what was drawn.
    test.setTimeout(240_000);
    const p = admin.page;
    let hiddenSomewhere = false;
    try {
      for (const visibility of ['false', '{"viewport":{"mobile":false}}', '{"viewport":{"tablet":false,"desktop":false}}', '{"viewport":{"mobile":true}}']) {
        const hidden = blocksContent.replace('<!-- wp:hiraste/section-hero {', `<!-- wp:hiraste/section-hero {"metadata":{"blockVisibility":${visibility}},`);
        expect(hidden).not.toBe(blocksContent);
        const made = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: 'Hidden hero', status: 'draft', content: hidden } });
        const id = (await made.json()).id;
        try {
          // A phone, a small tablet and a desktop.
          for (const width of [375, 600, 1440]) {
            await p.setViewportSize({ width, height: 900 });
            await p.goto(`/?page_id=${id}&preview=true`, { waitUntil: 'load' });
            // Stand-ins for the title bars UiCore and Hello Elementor print above the content.
            await p.evaluate(() => {
              document.body.insertAdjacentHTML('afterbegin', '<div class="uicore-page-title"><h1>Hidden hero</h1></div><div class="page-header"><h1 class="entry-title">Hidden hero</h1></div>');
            });
            const where = `${visibility} at ${width}px`;
            // The draft really opened, not a 404.
            await expect(p, where).toHaveTitle(/Hidden hero/);
            await expect(p.locator('.hiraste-sr').first(), where).toBeAttached();
            const heroShown = await p.locator('.hiraste-sr h1').isVisible();
            hiddenSomewhere = hiddenSomewhere || !heroShown;
            for (const title of ['h1.wp-block-post-title', '.uicore-page-title', '.page-header']) {
              if (heroShown) {
                await expect(p.locator(title), `${title}, ${where}`).toBeHidden();
              } else {
                await expect(p.locator(title), `${title}, ${where}`).toBeVisible();
              }
            }
          }
        } finally {
          await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
        }
      }
    } finally {
      await p.setViewportSize({ width: 1280, height: 720 });
    }
    // The test site runs the latest WordPress, which hides blocks, so the hidden cases above really were tested.
    expect(hiddenSomewhere).toBe(true);
  });

  test('a new page started from the layout opens with its sections; other new pages are plain', async () => {
    const start = async (query) => {
      const res = await admin.context.request.get(`/wp-admin/post-new.php?post_type=page${query}`, { timeout: 60_000 });
      expect(res.ok()).toBeTruthy();
      return res.text();
    };

    const withLayout = await start('&hiraste_layout=social-responsibility');
    // The editor is handed the title and the sections as the page's starting content.
    expect(withLayout).toMatch(/"title":"Social Responsibility","content":"[^"]*wp:hiraste\\?\/section-hero/);
    expect(withLayout).toMatch(/wp:hiraste\\?\/section-cards/);

    // An unknown layout name, or none, gives an ordinary empty page.
    expect(await start('&hiraste_layout=nope')).not.toMatch(/"title":"Social Responsibility"/);
    expect(await start('')).not.toMatch(/"title":"Social Responsibility"/);
  });

  test('a page from the Add New route is saved already holding the layout, and locked', async () => {
    const res = await admin.context.request.get('/wp-admin/post-new.php?post_type=page&hiraste_layout=social-responsibility', { timeout: 60_000 });
    const id = Number((await res.text()).match(/post_ID[^0-9]{1,40}(\d+)/)[1]);
    try {
      const draft = await (await admin.context.request.get(`/wp-json/wp/v2/pages/${id}?context=edit`, { headers: admin.headers })).json();
      // The saved page, not just the editor's view of it, holds the sections, so the first save cannot re-lay it out.
      expect(draft.content.raw).toMatch(/wp:hiraste\/section-hero/);
      expect(draft.content.raw).toMatch(/wp:hiraste\/section-cards/);
      expect(draft.meta._blueworx_page_lock).toBe(true);
    } finally {
      await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
    }
  });

  test('pages written by tools: spaced block markup is still locked, old picture addresses still load, a cleared hero title keeps the page heading', async ({ baseURL }) => {
    // Many pages are written and opened one after another, each waiting for its pictures.
    test.setTimeout(240_000);
    const make = async (content, status = 'draft') => {
      const res = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: 'Odd page', status: status, content } });
      expect(res.ok()).toBeTruthy();
      return (await res.json()).id;
    };
    const ids = [];
    try {
      // Extra spaces in the block comment: still the same block, still locked.
      const spaced = await make(`<!--   wp:hiraste/section-photo {"imageUrl":"${baseURL}/wp-content/plugins/blueworx_hiraste_enhancements/assets/images/social-responsibility/wide.jpg","imageAlt":"A lodge by a lake"} /-->`);
      ids.push(spaced);
      const full = await (await admin.context.request.get(`/wp-json/wp/v2/pages/${spaced}?context=edit`, { headers: admin.headers })).json();
      expect(full.meta._blueworx_page_lock).toBe(true);

      // A stray closing comment is not a section: an ordinary page holding one is not locked.
      const stray = await make('<!-- wp:paragraph --><p>Hi</p><!-- /wp:paragraph -->\n<!-- /wp:hiraste/section-photo -->');
      ids.push(stray);
      const strayFull = await (await admin.context.request.get(`/wp-json/wp/v2/pages/${stray}?context=edit`, { headers: admin.headers })).json();
      expect(strayFull.meta._blueworx_page_lock).toBeFalsy();

      // A picture saved by an earlier build with a full address loads from where the plugin is now.
      await admin.page.goto(`/?page_id=${spaced}&preview=true`, { waitUntil: 'load' });
      const src = await admin.page.locator('.hiraste-sr-photo__image').getAttribute('src');
      expect(src).toContain('/assets/images/social-responsibility/wide.jpg');
      expect(src).toContain('/wp-content/plugins/');
      await admin.page.waitForFunction(() => { const i = document.querySelector('.hiraste-sr-photo__image'); return i && i.complete; });
      expect(await admin.page.locator('.hiraste-sr-photo__image').evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);

      // A page saved on another domain, under another plugins folder, or before the plugin folder was renamed still
      // finds its bundled pictures here: the address is worked out when the page is shown, never kept from the old site.
      for (const old of [
        'https://old-site.example/wp-content/plugins/blueworx_hiraste_enhancements/assets/images/social-responsibility/wide.jpg',
        'http://old-site.example:8080/custom-plugins/Blueworx_Hiraste_Enhancements/assets/images/social-responsibility/wide.jpg',
        '//old-site.example/wp-content/mu/blueworx_hiraste_enhancements/assets/images/social-responsibility/wide.jpg',
        '/old-folder/blueworx_hiraste_enhancements/assets/images/social-responsibility/wide.jpg',
      ]) {
        const moved = await make(`<!-- wp:hiraste/section-photo {"imageUrl":"${old}","imageAlt":"A lodge by a lake"} /-->`);
        ids.push(moved);
        await admin.page.goto(`/?page_id=${moved}&preview=true`, { waitUntil: 'load' });
        const movedSrc = await admin.page.locator('.hiraste-sr-photo__image').getAttribute('src');
        expect(movedSrc, old).toContain(new URL(baseURL).host);
        expect(movedSrc, old).toMatch(/\/assets\/images\/social-responsibility\/wide\.jpg$/);
        await admin.page.waitForFunction(() => { const i = document.querySelector('.hiraste-sr-photo__image'); return i && i.complete; });
        expect(await admin.page.locator('.hiraste-sr-photo__image').evaluate((i) => i.naturalWidth), old).toBeGreaterThan(0);
      }

      // Somebody else's picture in a similarly named folder is left exactly as it is.
      const external = await make('<!-- wp:hiraste/section-photo {"imageUrl":"https://cdn.example.com/assets/images/social-responsibility/other.jpg","imageAlt":"Elsewhere"} /-->');
      ids.push(external);
      await admin.page.goto(`/?page_id=${external}&preview=true`, { waitUntil: 'load' });
      expect(await admin.page.locator('.hiraste-sr-photo__image').getAttribute('src')).toBe('https://cdn.example.com/assets/images/social-responsibility/other.jpg');

      // Even when it shares a bundled picture's filename.
      const sameName = await make('<!-- wp:hiraste/section-photo {"imageUrl":"https://cdn.example.com/assets/images/social-responsibility/wide.jpg","imageAlt":"Elsewhere"} /-->');
      ids.push(sameName);
      await admin.page.goto(`/?page_id=${sameName}&preview=true`, { waitUntil: 'load' });
      expect(await admin.page.locator('.hiraste-sr-photo__image').getAttribute('src')).toBe('https://cdn.example.com/assets/images/social-responsibility/wide.jpg');

      // Another plugin's picture with the same path and filename, and a filename that differs only in capitals, are left alone.
      for (const own of [`${baseURL}/wp-content/plugins/another-plugin/assets/images/social-responsibility/wide.jpg`, `${baseURL}/wp-content/plugins/blueworx_hiraste_enhancements/assets/images/social-responsibility/Wide.jpg`]) {
        const other = await make(`<!-- wp:hiraste/section-photo {"imageUrl":"${own}","imageAlt":"Not ours"} /-->`);
        ids.push(other);
        await admin.page.goto(`/?page_id=${other}&preview=true`, { waitUntil: 'load' });
        expect(await admin.page.locator('.hiraste-sr-photo__image').getAttribute('src')).toBe(own);
      }

      // An unrelated picture on this same site, outside the plugins folder, is left alone too.
      const sameSite = await make(`<!-- wp:hiraste/section-photo {"imageUrl":"${baseURL}/wp-content/uploads/assets/images/social-responsibility/wide.jpg","imageAlt":"Ours, not the plugin's"} /-->`);
      ids.push(sameSite);
      await admin.page.goto(`/?page_id=${sameSite}&preview=true`, { waitUntil: 'load' });
      expect(await admin.page.locator('.hiraste-sr-photo__image').getAttribute('src')).toBe(`${baseURL}/wp-content/uploads/assets/images/social-responsibility/wide.jpg`);

      // A hero with no title leaves the page its own heading (the theme's title); a hero with one carries it.
      const noTitle = await make('<!-- wp:hiraste/section-hero {"imageUrl":"social-responsibility/hero.jpg","imageAlt":"Chalk cliffs"} /-->');
      ids.push(noTitle);
      await admin.page.goto(`/?page_id=${noTitle}&preview=true`, { waitUntil: 'load' });
      await expect(admin.page.locator('h1')).toHaveCount(1);
      await expect(admin.page.locator('.hiraste-sr h1')).toHaveCount(0);

      // With a titled hero the page's own title is dropped, but other posts' titles in a list of posts stay.
      const withList = await make(
        '<!-- wp:hiraste/section-hero {"title":"Hero title","imageUrl":"social-responsibility/hero.jpg","imageAlt":"Chalk cliffs"} /-->\n\n' +
        '<!-- wp:query {"query":{"perPage":3,"postType":"post","inherit":false}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:post-title {"isLink":true} /--><!-- /wp:post-template --></div><!-- /wp:query -->'
      );
      ids.push(withList);
      await admin.page.goto(`/?page_id=${withList}&preview=true`, { waitUntil: 'load' });
      await expect(admin.page.locator('h1')).toHaveCount(1);
      await expect(admin.page.locator('.hiraste-sr h1')).toHaveText('Hero title');
      expect(await admin.page.locator('.wp-block-query .wp-block-post-title').count()).toBeGreaterThan(0);

      // A linked title that is not the page's own heading (a link to this page, say) stays: only the unlinked main title goes.
      const withLink = await make(
        '<!-- wp:hiraste/section-hero {"title":"Hero title","imageUrl":"social-responsibility/hero.jpg","imageAlt":"Chalk cliffs"} /-->\n\n' +
        '<!-- wp:post-title {"level":3,"isLink":true} /-->'
      );
      ids.push(withLink);
      await admin.page.goto(`/?page_id=${withLink}&preview=true`, { waitUntil: 'load' });
      await expect(admin.page.locator('h1')).toHaveCount(1);
      await expect(admin.page.locator('.hiraste-sr h1')).toHaveText('Hero title');
      await expect(admin.page.locator('.wp-block-post-title a')).toHaveCount(1);

      // A page split with Page Breaks shows one part at a time: only the part on show decides the heading and the fonts.
      const FONTS = 'fonts.googleapis.com/css2?family=Merriweather';
      const hero = '<!-- wp:hiraste/section-hero {"title":"Hero title","imageUrl":"social-responsibility/hero.jpg","imageAlt":"Chalk cliffs"} /-->';
      const para = '<!-- wp:paragraph --><p>Another part</p><!-- /wp:paragraph -->';
      const brk = '<!-- wp:nextpage -->\n<!--nextpage-->\n<!-- /wp:nextpage -->';
      const splits = [
        { name: 'hero first', content: hero + '\n' + brk + '\n' + para, parts: [true, false] },
        { name: 'hero second', content: para + '\n' + brk + '\n' + hero, parts: [false, true] },
        { name: 'break at the start', content: '<!--nextpage-->\n' + hero + '\n<!--nextpage-->\n' + para, parts: [true, false] },
      ];
      for (const split of splits) {
        const paged = await make(split.content);
        ids.push(paged);
        for (const [index, heroShown] of split.parts.entries()) {
          await admin.page.goto(`/?page_id=${paged}&page=${index + 1}&preview=true`, { waitUntil: 'load' });
          const label = split.name + ', part ' + (index + 1);
          await expect(admin.page.locator('h1'), label).toHaveCount(1);
          if (heroShown) {
            await expect(admin.page.locator('.hiraste-sr h1'), label).toHaveText('Hero title');
          } else {
            await expect(admin.page.locator('.hiraste-sr'), label).toHaveCount(0);
            await expect(admin.page.locator('h1'), label).toHaveText('Odd page');
          }
          expect((await admin.page.content()).includes(FONTS), label + ' fonts').toBe(heroShown);
        }
      }

      // A photo with no picture draws nothing, so it does not bring the fonts either.
      const blank = await make('<!-- wp:hiraste/section-photo {"imageAlt":"No picture yet"} /-->');
      ids.push(blank);
      await admin.page.goto(`/?page_id=${blank}&preview=true`, { waitUntil: 'load' });
      await expect(admin.page.locator('.hiraste-sr')).toHaveCount(0);
      expect((await admin.page.content()).includes(FONTS), 'blank photo, fonts').toBe(false);

      // A password-protected page shows only the password form, so the theme's title stays.
      const locked = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: 'Locked away', status: 'publish', password: 'secret', content: '<!-- wp:hiraste/section-hero {"title":"Hero title","imageUrl":"social-responsibility/hero.jpg","imageAlt":"Chalk cliffs"} /-->' } });
      expect(locked.ok()).toBeTruthy();
      const lockedId = (await locked.json()).id;
      ids.push(lockedId);
      const visitor = await admin.page.context().browser().newContext();
      try {
        const vp = await visitor.newPage();
        await vp.goto(`${baseURL}/?page_id=${lockedId}`, { waitUntil: 'load' });
        await expect(vp.locator('form.post-password-form, form[action*="postpass"]')).toHaveCount(1);
        await expect(vp.locator('h1', { hasText: 'Locked away' })).toHaveCount(1);
        expect(await vp.content(), 'no section is shown, so no fonts').not.toContain('fonts.googleapis.com/css2?family=Merriweather');
      } finally {
        await visitor.close();
      }

      // A list that includes the page being viewed keeps that page's entry, title and link too.
      const listsItself = await make(
        '<!-- wp:hiraste/section-hero {"title":"Hero title","imageUrl":"social-responsibility/hero.jpg","imageAlt":"Chalk cliffs"} /-->\n\n' +
        '<!-- wp:query {"query":{"perPage":20,"postType":"page","inherit":false}} --><div class="wp-block-query"><!-- wp:post-template --><!-- wp:post-title {"isLink":true} /--><!-- /wp:post-template --></div><!-- /wp:query -->',
        'publish'
      );
      ids.push(listsItself);
      await admin.page.goto(`/?page_id=${listsItself}`, { waitUntil: 'load' });
      await expect(admin.page.locator('h1')).toHaveCount(1);
      await expect(admin.page.locator('.wp-block-query .wp-block-post-title a', { hasText: 'Odd page' })).toHaveCount(1);
    } finally {
      for (const id of ids) {
        await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
      }
    }
  });

  test('the Google fonts load only on pages with a section, and previews fit the editor canvas', async () => {
    const fontsOn = async (address) => (await (await admin.context.request.get(address)).text()).includes('fonts.googleapis.com/css2?family=Merriweather');
    expect(await fontsOn(`/?page_id=${pageId}&preview=true`), 'the layout page').toBe(true);
    // They arrive with the page's head, not after the content, so the text does not shift when they load.
    const layoutHtml = await (await admin.context.request.get(`/?page_id=${pageId}&preview=true`)).text();
    expect(layoutHtml.indexOf('fonts.googleapis.com/css2?family=Merriweather')).toBeLessThan(layoutHtml.indexOf('</head>'));
    for (const address of ['/', '/?s=test']) {
      expect(await fontsOn(address), address).toBe(false);
    }
    // The editor canvas gets the fonts by an @import with no semicolon in the address, which WordPress 6.2's style reader accepts.
    const editor = await (await admin.context.request.get(`/wp-admin/post.php?post=${pageId}&action=edit`)).text();
    expect(editor).toContain('fonts.googleapis.com/css?family=Merriweather');
    // ...and only that way, so the editor does not ask for the same fonts twice.
    expect(editor).not.toMatch(/css2\?family=Merriweather/);
    // In the editor the preview takes the canvas's width; only the public page spans the browser window.
    const css = fs.readFileSync(path.join(__dirname, '..', 'blocks', 'section.css'), 'utf8');
    expect(css).toMatch(/\.editor-styles-wrapper\s+\.hiraste-sr\s*\{[^}]*width:\s*100%/);
  });

  test('section previews are asked for with POST, so long copy still renders', async () => {
    // The preview carries all the section's words: in a GET they would sit in the address and could pass a server's limit.
    expect(fs.readFileSync(path.join(__dirname, '..', 'blocks', 'editor.js'), 'utf8')).toMatch(/httpMethod:\s*'POST'/);
    const long = 'Long copy. '.repeat(1500);
    const res = await admin.context.request.post('/wp-json/wp/v2/block-renderer/hiraste/section-intro?context=edit', { headers: admin.headers, data: { attributes: { heading: 'A heading', paragraphs: [long, long] } } });
    expect(res.ok()).toBeTruthy();
    expect((await res.json()).rendered).toContain('A heading');
  });

  test('a photo cards section added on its own starts with two editable cards', async () => {
    const res = await admin.context.request.post('/wp-json/wp/v2/block-renderer/hiraste/section-cards?context=edit', { headers: admin.headers, data: { attributes: {} } });
    expect(res.ok()).toBeTruthy();
    const html = (await res.json()).rendered;
    expect(html).toContain('Destinations');
    expect(html).toContain('Collections');
    expect((html.match(/hiraste-sr-cards__card/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  test('only layout pages are locked; an ordinary new page is left alone', async () => {
    const plain = await admin.context.request.post('/wp-json/wp/v2/pages', {
      headers: admin.headers,
      data: { title: 'Plain page', status: 'draft', content: '<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->' },
    });
    expect(plain.ok()).toBeTruthy();
    const plainId = (await plain.json()).id;
    try {
      const full = await admin.context.request.get(`/wp-json/wp/v2/pages/${plainId}?context=edit`, { headers: admin.headers });
      expect((await full.json()).meta._blueworx_page_lock).toBeFalsy();
    } finally {
      await admin.context.request.delete(`/wp-json/wp/v2/pages/${plainId}?force=true`, { headers: admin.headers });
    }
  });

  test('matches the design at desktop 1440', async () => {
    const p = admin.page;
    await p.setViewportSize({ width: 1440, height: 900 });
    await open();

    const hero = await p.locator('.hiraste-sr-hero').boundingBox();
    expect(Math.round(hero.height)).toBe(445);
    expect(Math.round(hero.width)).toBe(1440);

    const css = (sel, prop) => p.locator(sel).first().evaluate((el, pr) => getComputedStyle(el)[pr], prop);
    expect(await css('.hiraste-sr-hero__title', 'fontSize')).toBe('72px');
    expect(await css('.hiraste-sr-hero__title', 'color')).toBe('rgb(255, 255, 255)');
    expect(await css('.hiraste-sr__eyebrow', 'fontSize')).toBe('48px');
    expect(await css('.hiraste-sr__eyebrow', 'letterSpacing')).toBe('2.4px');
    expect(await css('.hiraste-sr__eyebrow', 'color')).toBe('rgb(228, 158, 72)');
    expect(await css('.hiraste-sr__eyebrow', 'textTransform')).toBe('uppercase');
    // The label sits centred over its heading.
    const centres = await p.locator('.hiraste-sr-feature').first().evaluate((sec) => { const mid = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }; return [mid(sec.querySelector('.hiraste-sr__eyebrow')), mid(sec.querySelector('.hiraste-sr__heading'))]; });
    expect(Math.abs(centres[0] - centres[1])).toBeLessThan(2);
    expect(Math.abs(centres[0] - 720)).toBeLessThan(2);
    expect(await css('.hiraste-sr__heading', 'fontSize')).toBe('36px');
    expect(await css('.hiraste-sr__heading', 'color')).toBe('rgb(37, 90, 107)');
    expect(await css('.hiraste-sr-intro__text p', 'fontSize')).toBe('16px');
    expect(await css('.hiraste-sr__lead', 'fontSize')).toBe('20px');
    expect(await css('.hiraste-sr__line', 'width')).toBe('2px');
    expect(await css('.hiraste-sr__line', 'height')).toBe('160px');
    expect(await css('.hiraste-sr__line', 'backgroundColor')).toBe('rgb(231, 163, 73)');
    expect(await css('.hiraste-sr-feature--band .hiraste-sr-feature__band', 'backgroundColor')).toBe('rgb(250, 236, 220)');

    // Letter spacing, line height and list style from the design.
    expect(await css('.hiraste-sr-hero__title', 'letterSpacing')).toBe('-2.88px');
    expect(await css('.hiraste-sr__heading', 'letterSpacing')).toBe('-1.44px');
    expect(await css('.hiraste-sr__eyebrow', 'lineHeight')).toBe('67.2px');
    expect(await css('.hiraste-sr-intro__text p', 'marginBottom')).toBe('25.6px');
    expect(await css('.hiraste-sr-feature__list', 'listStyleType')).toBe('disc');
    expect(await css('.hiraste-sr-feature__list', 'paddingLeft')).toBe('24px');
    expect(await css('.hiraste-sr-feature__list li', 'marginBottom')).toBe('0px');
    expect(await css('.hiraste-sr-feature__list li', 'display')).toBe('list-item');
    expect(await p.locator('.hiraste-sr-feature__list').first().evaluate((el) => getComputedStyle(el.querySelector('li'), '::marker').color)).toBe('rgb(37, 90, 107)');
    expect(await css('.hiraste-sr__signoff', 'lineHeight')).toBe('72px');
    expect(await css('.hiraste-sr-hero__image', 'objectPosition')).toBe('50% 7%');
    const bounds = await p.evaluate(() => {
      const top = document.querySelector('.hiraste-sr-hero').getBoundingClientRect().top + window.scrollY;
      const y = (e) => { const r = e.getBoundingClientRect(); return [r.top + window.scrollY - top, r.bottom + window.scrollY - top]; };
      const all = (s) => [...document.querySelectorAll(s)].map(y);
      const last = [...document.querySelectorAll('.hiraste-sr')].pop();
      return { title: y(document.querySelector('.hiraste-sr-hero__title')), lines: all('.hiraste-sr__line'), eyebrows: all('.hiraste-sr__eyebrow'), headings: all('.hiraste-sr h2'), intro: all('.hiraste-sr-intro__text'), photo: y(document.querySelector('.hiraste-sr-photo__image')), bands: all('.hiraste-sr-feature--band .hiraste-sr-feature__band, .hiraste-sr-cards__band'), rows: all('.hiraste-sr-feature__columns'), signoff: y(document.querySelector('.hiraste-sr__signoff')), cards: all('.hiraste-sr-cards__photo'), labels: all('.hiraste-sr-cards__label'), end: y(last)[1] };
    });
    // The title's text box starts 269px down the hero.
    expect(Math.abs(bounds.title[0] - 269)).toBeLessThan(1.5);
    // Spacing that does not depend on how the words wrap is exact.
    expect(Math.round(bounds.headings[0][0] - bounds.eyebrows[0][1])).toBe(24);
    expect(Math.round(bounds.intro[0][0] - bounds.headings[0][1])).toBe(24);
    for (let i = 1; i < 4; i++) {
      expect(Math.round(bounds.rows[i - 1][0] - bounds.headings[i][1])).toBe(66);
    }
    expect(Math.round(bounds.signoff[0] - bounds.intro[1][1])).toBe(40);
    // The orange lines overlap what they sit between: 73px over the hero, 73px over the wide photo's bottom.
    expect(Math.round(bounds.lines[0][0])).toBe(372);
    expect(Math.round(bounds.lines[0][0] - 445 + 73)).toBe(0);
    expect(Math.round(bounds.photo[1] - bounds.lines[1][0])).toBe(73);
    // Intro words to the wide photo: a 52px gap and no line.
    expect(Math.round(bounds.photo[0] - bounds.intro[0][1])).toBe(52);
    // Gap from a line's end to the next label: 41 to 51px (the band's lines add the band's own edge).
    expect(Math.round(bounds.eyebrows[0][0] - bounds.lines[0][1])).toBeGreaterThanOrEqual(41);
    expect(Math.round(bounds.eyebrows[0][0] - bounds.lines[0][1])).toBeLessThanOrEqual(51);
    // The Places band starts 76px down the line above and ends 80px into the line below (about 876px tall).
    expect(Math.round(bounds.bands[0][0] - bounds.lines[2][0])).toBe(76);
    expect(Math.round(bounds.lines[3][0] + 80 - bounds.bands[0][1])).toBe(0);
    expect(Math.abs(bounds.bands[0][1] - bounds.bands[0][0] - 876)).toBeLessThan(12);
    expect(Math.abs(bounds.bands[0][0] - 2450)).toBeLessThan(12);
    // Destinations and Collections: the band starts 74px down its line, the cards are 151px below the band's top,
    // and the footer is 105px under the labels.
    expect(Math.round(bounds.bands[1][0] - bounds.lines[5][0])).toBe(74);
    expect(Math.round(bounds.cards[0][0] - bounds.bands[1][0])).toBe(151);
    expect(Math.round(bounds.end - bounds.labels[0][1])).toBe(105);
    // The whole page, hero top to footer: about 5674px.
    expect(Math.abs(bounds.end - 5674)).toBeLessThan(30);

    expect(await css('.hiraste-sr__signoff', 'fontSize')).toBe('60px');
    expect(await css('.hiraste-sr__signoff', 'letterSpacing')).toBe('-2.4px');
    expect(await css('.hiraste-sr__signoff', 'color')).toBe('rgb(37, 90, 107)');
    expect(await css('.hiraste-sr-cards__label', 'fontSize')).toBe('32px');
    expect(await css('.hiraste-sr-cards__label', 'letterSpacing')).toBe('-1.28px');
    expect(await css('.hiraste-sr-cards__label', 'color')).toBe('rgb(228, 158, 72)');
    expect(await css('.hiraste-sr-cards__band', 'backgroundColor')).toBe('rgb(250, 236, 220)');
    const cardBoxes = await p.locator('.hiraste-sr-cards__card').evaluateAll((list) => list.map((a) => { const r = a.getBoundingClientRect(); const ph = a.querySelector('.hiraste-sr-cards__photo').getBoundingClientRect(); const lb = a.querySelector('.hiraste-sr-cards__label').getBoundingClientRect(); return { x: r.x, w: r.width, photoH: ph.height, gapToLabel: lb.top - ph.bottom }; }));
    expect(cardBoxes.map((b) => Math.round(b.w))).toEqual([620, 620]);
    expect(cardBoxes.map((b) => Math.round(b.photoH))).toEqual([322, 322]);
    expect(Math.round(cardBoxes[1].x - cardBoxes[0].x - cardBoxes[0].w)).toBe(40);
    expect(Math.round(cardBoxes[0].gapToLabel)).toBe(24);

    const wide = await p.locator('.hiraste-sr-photo__image').boundingBox();
    expect(Math.round(wide.width)).toBe(1280);
    expect(Math.round(wide.height)).toBe(493);

    // People: photo on the left, 616 x 442. Places: photo on the right, 616 x 416. Planet: photo on the left, 616 x 400.
    const sizes = [[442, 'left'], [416, 'right'], [400, 'left']];
    const features = p.locator('.hiraste-sr-feature');
    for (let i = 0; i < sizes.length; i++) {
      const photo = await features.nth(i).locator('.hiraste-sr-feature__photo').boundingBox();
      const text = await features.nth(i).locator('.hiraste-sr-feature__text').boundingBox();
      expect(Math.round(photo.width)).toBe(616);
      expect(Math.round(text.width)).toBe(614);
      expect(Math.round(photo.height)).toBe(sizes[i][0]);
      if (sizes[i][1] === 'left') {
        expect(photo.x).toBeLessThan(text.x);
      } else {
        expect(photo.x).toBeGreaterThan(text.x);
      }
    }

    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await p.screenshot({ path: path.join(SHOTS, 'desktop-1440.png'), fullPage: true });
  });

  test('older pages are brought up to date, a long title keeps clear of the next section, and spacing tricks stay on layout pages', async () => {
    test.setTimeout(240_000);
    const p = admin.page;
    await p.setViewportSize({ width: 1440, height: 900 });
    const made = [];
    const make = async (title, content) => {
      const res = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title, status: 'draft', content } });
      const id = (await res.json()).id;
      made.push(id);
      return id;
    };
    const block = (name) => blocksContent.match(new RegExp(`<!-- wp:hiraste/section-${name} [^]*?/-->`))[0];
    const stray = () => p.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '.content-area::before { content: ""; display: block; width: 2px; height: 115px; }';
      document.head.appendChild(style);
      const area = document.createElement('div');
      area.className = 'content-area';
      area.id = 'stray-area';
      document.body.insertAdjacentElement('afterbegin', area);
      return getComputedStyle(area, '::before').display;
    });
    try {
      // A page saved before these design changes: no hero crop, no "line" setting, the closing line still a plain paragraph.
      const old = blocksContent
        .replace(/,?"imagePosition":"50% 7%"/, '')
        .replace(/,?"line":false/, '')
        .replace(/\],"lead":"(Because[^"]*)"/, ',"$1"]');
      expect(old).not.toBe(blocksContent);
      expect(old).not.toContain('imagePosition');
      const oldId = await make('Older layout', old);
      await p.goto(`/?page_id=${oldId}&preview=true`, { waitUntil: 'load' });
      expect(await p.locator('.hiraste-sr-hero__image').evaluate((e) => getComputedStyle(e).objectPosition)).toBe('50% 7%');
      await expect(p.locator('.hiraste-sr-photo .hiraste-sr__line')).toHaveCount(0);
      await expect(p.locator('.hiraste-sr__lead').last()).toContainText('Because we believe the best stays');
      // The same page with the editor's defaults written in, as the editor's preview sends them, is brought up to date too.
      const withDefaults = old.replace('<!-- wp:hiraste/section-hero {', '<!-- wp:hiraste/section-hero {"imagePosition":"50% 50%",').replace('<!-- wp:hiraste/section-photo {', '<!-- wp:hiraste/section-photo {"line":true,');
      const defaultsId = await make('Older layout with defaults', withDefaults);
      await p.goto(`/?page_id=${defaultsId}&preview=true`, { waitUntil: 'load' });
      expect(await p.locator('.hiraste-sr-hero__image').evaluate((e) => getComputedStyle(e).objectPosition)).toBe('50% 7%');
      await expect(p.locator('.hiraste-sr-photo .hiraste-sr__line')).toHaveCount(0);
      // A replaced wide photo still follows the layout: no line above it.
      const replaced = old.replace("\"imageUrl\":\"social-responsibility/wide.jpg\"", '"imageUrl":"https://example.com/other.jpg"');
      expect(replaced).not.toBe(old);
      const replacedId = await make('Replaced wide photo', replaced);
      await p.goto(`/?page_id=${replacedId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('.hiraste-sr-photo')).toHaveCount(1);
      await expect(p.locator('.hiraste-sr-photo .hiraste-sr__line')).toHaveCount(0);
      // Edited words are left alone: a changed closing line stays a plain paragraph.
      const edited = old.replace('leave you with wonderful memories', 'leave you with lovely memories');
      const editedId = await make('Edited closing', edited);
      await p.goto(`/?page_id=${editedId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('.hiraste-sr__lead').filter({ hasText: 'lovely memories' })).toHaveCount(0);
      await expect(p.getByText('lovely memories')).toHaveCount(1);

      // A hero title that wraps to two lines: the first orange line starts below the title, not over it.
      const longTitle = blocksContent.replace('"title":"Social Responsibility"', '"title":"Social Responsibility and the way we think about every stay we share with you"');
      expect(longTitle).not.toBe(blocksContent);
      const longId = await make('Long title', longTitle);
      await p.goto(`/?page_id=${longId}&preview=true`, { waitUntil: 'load' });
      const gap = await p.evaluate(() => document.querySelector('.hiraste-sr__line').getBoundingClientRect().top - document.querySelector('.hiraste-sr-hero__title').getBoundingClientRect().bottom);
      expect(gap).toBeGreaterThanOrEqual(-1);

      // An ordinary page with a photo-and-text section keeps its wide photos' lines.
      const galleryId = await make('Gallery', `${block('feature')}

<!-- wp:hiraste/section-photo {"imageUrl":"https://example.com/a.jpg","line":true} /-->`);
      await p.goto(`/?page_id=${galleryId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('.hiraste-sr-photo .hiraste-sr__line')).toHaveCount(1);
      // A hero, an empty intro and a paragraph: not a whole-page layout.
      const emptyId = await make('Empty intro', `${block('hero')}

<!-- wp:hiraste/section-intro {} /-->

<!-- wp:paragraph --><p>Hello there</p><!-- /wp:paragraph -->`);
      await p.goto(`/?page_id=${emptyId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('body')).not.toHaveClass(/hiraste-full-layout/);
      expect(await stray()).toBe('block');

      // A hero followed by an ordinary paragraph is not pulled over it; the stray line stays on a page of one section.
      const plainId = await make('Hero then paragraph', `${block('hero')}\n\n<!-- wp:paragraph --><p>Hello there</p><!-- /wp:paragraph -->`);
      await p.goto(`/?page_id=${plainId}&preview=true`, { waitUntil: 'load' });
      expect(await p.locator('.hiraste-sr-hero').evaluate((e) => getComputedStyle(e).marginBottom)).toBe('0px');
      const cardsId = await make('Only cards', block('cards'));
      await p.goto(`/?page_id=${cardsId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('body')).not.toHaveClass(/hiraste-full-layout/);
      expect(await stray()).toBe('block');
      // A hero with one paragraph under it is not a whole-page layout either.
      await p.goto(`/?page_id=${plainId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('body')).not.toHaveClass(/hiraste-full-layout/);
      expect(await stray()).toBe('block');
      // The whole layout is.
      await p.goto(`/?page_id=${oldId}&preview=true`, { waitUntil: 'load' });
      await expect(p.locator('body')).toHaveClass(/hiraste-full-layout/);
      expect(await stray()).toBe('none');

      // A long unbroken word in a photo-right row does not push the photo off the screen.
      const wide = blocksContent.replace('Behind every great stay', 'https://example.com/' + 'a'.repeat(300) + ' Behind every great stay').replace('"photoSide":"left"', '"photoSide":"right"');
      const wideId = await make('Long word', wide);
      await p.goto(`/?page_id=${wideId}&preview=true`, { waitUntil: 'load' });
      const photoRight = await p.locator('.hiraste-sr-feature__photo').first().evaluate((e) => e.getBoundingClientRect().right);
      expect(photoRight).toBeLessThanOrEqual(1441);
      // The long word wraps inside its own column instead of running into the photo or off the page.
      expect(await p.locator('.hiraste-sr-feature__text').first().evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    } finally {
      for (const id of made) {
        await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
      }
    }
  });

  for (const [name, width] of [['tablet', 768], ['mobile', 375]]) {
    test(`stacks to one column with no sideways scrolling on ${name} ${width}`, async () => {
      const p = admin.page;
      await p.setViewportSize({ width, height: 900 });
      await open();

      // Nothing sticks out past the right edge of the screen.
      const overflow = await p.evaluate((w) => {
        const out = [];
        document.querySelectorAll('.hiraste-sr, .hiraste-sr *').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && (r.right > w + 1 || r.left < -1)) {
            out.push(el.className || el.tagName);
          }
        });
        return out;
      }, width);
      expect(overflow).toEqual([]);

      const features = p.locator('.hiraste-sr-feature');
      for (let i = 0; i < 3; i++) {
        const photo = await features.nth(i).locator('.hiraste-sr-feature__photo').boundingBox();
        const text = await features.nth(i).locator('.hiraste-sr-feature__text').boundingBox();
        // One column: one above the other, both the full width of the content.
        expect(Math.abs(photo.x - text.x)).toBeLessThan(2);
        expect(photo.y + photo.height <= text.y + 1 || text.y + text.height <= photo.y + 1).toBe(true);
      }
      if (width < 600) {
        const cards = await p.locator('.hiraste-sr-cards__card').evaluateAll((list) => list.map((a) => a.getBoundingClientRect().toJSON()));
        expect(cards[1].y).toBeGreaterThanOrEqual(cards[0].y + cards[0].height - 1);
        expect(Math.abs(cards[1].x - cards[0].x)).toBeLessThan(2);
      }
      // Labels keep the tighter letter spacing on a phone.
      if (width < 600) {
        expect(await p.locator('.hiraste-sr__eyebrow').first().evaluate((el) => getComputedStyle(el).letterSpacing)).toBe('1.2px');
      }
      const hero = await p.locator('.hiraste-sr-hero__title').evaluate((el) => getComputedStyle(el).fontSize);
      expect(parseFloat(hero)).toBeLessThan(72);

      await p.screenshot({ path: path.join(SHOTS, `${name}-${width}.png`), fullPage: true });
    });
  }

  test('is locked: words can change, the layout cannot', async ({ browser }) => {
    test.setTimeout(180_000);
    // The page was locked the moment it was made.
    const full = await admin.context.request.get(`/wp-json/wp/v2/pages/${pageId}?context=edit`, { headers: admin.headers });
    expect((await full.json()).meta._blueworx_page_lock).toBe(true);

    // A client login: an editor.
    const stamp = Date.now();
    const made = await admin.context.request.post('/wp-json/wp/v2/users', {
      headers: admin.headers,
      data: { username: `hiraste-${stamp}`, email: `hiraste-${stamp}@example.com`, password: `Pw-${stamp}-xYz!`, roles: ['editor'] },
    });
    expect(made.ok()).toBeTruthy();
    const editorId = (await made.json()).id;
    const client = await signIn(browser, `hiraste-${stamp}`, `Pw-${stamp}-xYz!`);
    try {
      const url = `/wp-json/wp/v2/pages/${pageId}`;

      // Changing words is allowed.
      const reworded = blocksContent.replace('Good stays should do good things.', 'Good stays do good things.');
      expect(reworded).not.toBe(blocksContent);
      const ok = await client.context.request.post(url, { headers: client.headers, data: { content: reworded } });
      expect(ok.ok()).toBeTruthy();
      const afterWords = await (await admin.context.request.get(`${url}?context=edit`, { headers: admin.headers })).json();
      expect(afterWords.content.raw).toContain('Good stays do good things.');

      // The photo side, sand band and photo height are layout: a save that changes them keeps the words and drops the rest.
      const layoutTry = afterWords.content.raw
        .replace('Good stays do good things.', 'Good stays do kind things.')
        .replace(/"photoHeight":442/, '"photoHeight":900')
        .replace(/"band":true/, '"band":false')
        .replace(/"line":false/, '"line":true')
        .replace(/"imagePosition":"50% 7%"/, '"imagePosition":"0% 0%"')
        .replace(/"photoSide":"right"/, '"photoSide":"left"');
      expect(layoutTry).toContain('"photoHeight":900');
      expect(layoutTry).toContain('"band":false');
      expect(layoutTry).toContain('"line":true');
      expect(layoutTry).toContain('"imagePosition":"0% 0%"');
      const layoutSave = await client.context.request.post(url, { headers: client.headers, data: { content: layoutTry } });
      expect(layoutSave.ok()).toBeTruthy();
      const afterLayout = (await (await admin.context.request.get(`${url}?context=edit`, { headers: admin.headers })).json()).content.raw;
      expect(afterLayout).toContain('Good stays do kind things.');
      expect(afterLayout).toContain('"photoHeight":442');
      expect(afterLayout).not.toContain('"photoHeight":900');
      expect(afterLayout).toContain('"band":true');
      // The hero's crop and the missing line above the wide photo are layout too.
      expect(afterLayout).toContain('"line":false');
      expect(afterLayout).toContain('"imagePosition":"50% 7%"');
      expect(afterLayout).toContain('"photoSide":"right"');
      // Hiding a section (all screens, or only phones) is layout too: a save that hides one is put back.
      // A note an editor adds is linked to its section in the same metadata, and keeps its link.
      for (const visibility of ['false', '{"viewport":{"mobile":false}}']) {
        const hideTry = afterLayout.replace('<!-- wp:hiraste/section-hero {', `<!-- wp:hiraste/section-hero {"metadata":{"noteId":7,"blockVisibility":${visibility}},`);
        expect(hideTry).toContain('blockVisibility');
        expect((await client.context.request.post(url, { headers: client.headers, data: { content: hideTry } })).ok()).toBeTruthy();
        const afterHide = (await (await admin.context.request.get(`${url}?context=edit`, { headers: admin.headers })).json()).content.raw;
        expect(afterHide).not.toContain('blockVisibility');
        expect(afterHide).toContain('"noteId":7');
      }
      // Extra CSS classes are layout too, and the two photo cards can be edited but not added to or taken away.
      const cardsTag = /<!-- wp:hiraste\/section-cards (\{.*\}) \/-->/.exec(afterLayout);
      expect(cardsTag).toBeTruthy();
      const cardsAttrs = JSON.parse(cardsTag[1]);
      expect(cardsAttrs.cards.length).toBe(2);
      const withCards = (cards) => afterLayout
        .replace(cardsTag[0], '<!-- wp:hiraste/section-cards ' + JSON.stringify({ ...cardsAttrs, cards }) + ' /-->')
        .replace('<!-- wp:hiraste/section-hero {', '<!-- wp:hiraste/section-hero {"className":"my-extra-class",');
      const readCards = async () => {
        const raw = (await (await admin.context.request.get(`${url}?context=edit`, { headers: admin.headers })).json()).content.raw;
        return { raw, attrs: JSON.parse(/<!-- wp:hiraste\/section-cards (\{.*\}) \/-->/.exec(raw)[1]) };
      };
      for (const cards of [[cardsAttrs.cards[0]], [], [...cardsAttrs.cards, cardsAttrs.cards[0]]]) {
        const cardSave = await client.context.request.post(url, { headers: client.headers, data: { content: withCards(cards) } });
        expect(cardSave.ok()).toBeTruthy();
        const after = await readCards();
        expect(after.attrs.cards, 'cards kept at two').toEqual(cardsAttrs.cards);
        expect(after.raw).not.toContain('my-extra-class');
      }
      // Each card's words, link and picture can still be changed.
      const edited = [{ ...cardsAttrs.cards[0], label: 'Where to stay', url: '/stay/' }, { ...cardsAttrs.cards[1], imageAlt: 'A new description' }];
      expect((await client.context.request.post(url, { headers: client.headers, data: { content: withCards(edited) } })).ok()).toBeTruthy();
      const editedNow = await readCards();
      expect(editedNow.attrs.cards).toEqual(edited);
      expect(editedNow.raw).not.toContain('my-extra-class');
      // A card cannot be emptied of its words or link: the last good ones are kept, so no card drops out of the page.
      const emptied = [{ ...edited[0], label: '', url: '  ' }, { ...edited[1], label: 'Collections now' }];
      expect((await client.context.request.post(url, { headers: client.headers, data: { content: withCards(emptied) } })).ok()).toBeTruthy();
      const emptiedNow = await readCards();
      expect(emptiedNow.attrs.cards[0].label).toBe('Where to stay');
      expect(emptiedNow.attrs.cards[0].url).toBe('/stay/');
      expect(emptiedNow.attrs.cards[1].label).toBe('Collections now');
      // A link that is not a working address (a typo in the start) is not kept either: the last good link stays.
      const typo = [{ ...edited[0], label: 'Where to stay', url: 'htps://example.com/stay/' }, edited[1]];
      expect((await client.context.request.post(url, { headers: client.headers, data: { content: withCards(typo) } })).ok()).toBeTruthy();
      expect((await readCards()).attrs.cards[0].url).toBe('/stay/');
      for (const half of ['https://', 'http:///x', 'mailto:', 'https://example com/', 'https://exa mple.com', '/stay here/']) {
        const incomplete = [{ ...edited[0], url: half }, edited[1]];
        expect((await client.context.request.post(url, { headers: client.headers, data: { content: withCards(incomplete) } })).ok()).toBeTruthy();
        expect((await readCards()).attrs.cards[0].url, half).toBe('/stay/');
      }
      // Relative and full addresses are fine.
      const fine = [{ ...edited[0], url: 'https://example.com/stay/' }, { ...edited[1], url: 'webcal://calendar.example.org' }];
      expect((await client.context.request.post(url, { headers: client.headers, data: { content: withCards(fine) } })).ok()).toBeTruthy();
      expect((await readCards()).attrs.cards.map((c) => c.url)).toEqual(['https://example.com/stay/', 'webcal://calendar.example.org']);
      const afterCards = (await readCards()).raw;
      // The blocks themselves offer no extra-classes box.
      for (const name of ['hero', 'intro', 'photo', 'feature', 'cards']) {
        const type = await (await admin.context.request.get(`/wp-json/wp/v2/block-types/hiraste/section-${name}`, { headers: admin.headers })).json();
        expect(type.supports.customClassName, name).toBe(false);
      }
      afterWords.content.raw = afterCards;

      // Moving, removing or adding a section is refused.
      const blocks = afterWords.content.raw.split('\n\n');
      const moved = [blocks[1], blocks[0], ...blocks.slice(2)].join('\n\n');
      const removed = blocks.slice(0, -1).join('\n\n');
      const added = afterWords.content.raw + '\n\n<!-- wp:paragraph --><p>Extra</p><!-- /wp:paragraph -->';
      for (const content of [moved, removed, added]) {
        await client.context.request.post(url, { headers: client.headers, data: { content } });
        const now = await (await admin.context.request.get(`${url}?context=edit`, { headers: admin.headers })).json();
        expect(now.content.raw).toBe(afterWords.content.raw);
      }
    } finally {
      await client.context.close();
      await admin.context.request.delete(`/wp-json/wp/v2/users/${editorId}?force=true&reassign=1`, { headers: admin.headers });
    }
  });
});
