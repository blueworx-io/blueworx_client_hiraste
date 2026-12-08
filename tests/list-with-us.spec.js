// The List With Us page: a locked whole-page layout built from the plugin's section blocks, with its enquiry
// form made in SureForms. SureForms is installed into the disposable test site by the first test.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const ADMIN_USER = process.env.WP_ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.WP_ADMIN_PASS || 'admin';
const SHOTS = path.join(__dirname, '..', 'test-results', 'list-with-us');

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

test.describe.serial('List With Us page', () => {
  test.setTimeout(180_000);
  let admin;
  let pageId;
  let formId;
  let blocksContent = '';

  test.beforeAll(async ({ browser }) => {
    fs.mkdirSync(SHOTS, { recursive: true });
    admin = await signIn(browser, ADMIN_USER, ADMIN_PASS);

    // The enquiry form lives in SureForms, so the test site needs it. Installed from wordpress.org, or switched on if it is already there.
    const plugins = await admin.context.request.get('/wp-json/wp/v2/plugins?search=sureforms', { headers: admin.headers });
    const have = (await plugins.json()).find((p) => p.plugin === 'sureforms/sureforms');
    if (!have) {
      const installed = await admin.context.request.post('/wp-json/wp/v2/plugins', {
        headers: admin.headers,
        data: { slug: 'sureforms', status: 'active' },
        timeout: 150_000,
      });
      expect(installed.ok(), 'SureForms installs on the test site').toBeTruthy();
    } else if (have.status !== 'active') {
      const activated = await admin.context.request.put('/wp-json/wp/v2/plugins/sureforms/sureforms', { headers: admin.headers, data: { status: 'active' } });
      expect(activated.ok()).toBeTruthy();
    }

    // The form is made the first time an administrator opens the dashboard with SureForms on.
    await admin.page.goto('/wp-admin/', { timeout: 60_000 });

    const patterns = await admin.context.request.get('/wp-json/wp/v2/block-patterns/patterns', { headers: admin.headers });
    expect(patterns.ok()).toBeTruthy();
    const pattern = (await patterns.json()).find((p) => p.name === 'hiraste/page-list-with-us');
    expect(pattern, 'the layout is in the pattern inserter').toBeTruthy();
    blocksContent = pattern.content;

    // A new page made from it stays a draft.
    const made = await admin.context.request.post('/wp-json/wp/v2/pages', {
      headers: admin.headers,
      data: { title: 'List With Us', status: 'draft', content: blocksContent },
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

  const open = async (width = 1440) => {
    await admin.page.setViewportSize({ width, height: 900 });
    await admin.page.goto(`/?page_id=${pageId}&preview=true`, { waitUntil: 'load' });
    // Pictures load only as they near the screen: scroll through, then wait for them all.
    await admin.page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 100));
      }
      await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; setTimeout(r, 40000); }))));
      window.scrollTo(0, 0);
    });
  };

  test('the theme title bar is hidden above the hero and the headings stay in sentence case', async () => {
    await open();
    const p = admin.page;

    // The theme (UiCore) is not on the test site, so stand in for what it does: a title bar, and capitals on every heading.
    await expect(p.locator('body')).toHaveClass(/hiraste-hero-page/);
    await p.evaluate(() => {
      const bar = document.createElement('div');
      bar.className = 'uicore-page-title';
      bar.textContent = 'Theme title bar';
      document.body.prepend(bar);
      const style = document.createElement('style');
      style.textContent = 'h1, h2, h3 { text-transform: uppercase; }';
      document.head.appendChild(style);
    });
    await expect(p.locator('.uicore-page-title')).toBeHidden();
    for (const sel of ['.hiraste-sr h1', '.hiraste-sr h2', '.hiraste-sr h3']) {
      const transforms = await p.locator(sel).evaluateAll((els) => els.map((el) => getComputedStyle(el).textTransform));
      expect(transforms.length, sel).toBeGreaterThan(0);
      expect(new Set(transforms), sel).toEqual(new Set(['none']));
    }
    expect(await p.locator('.hiraste-sr__eyebrow').first().evaluate((el) => getComputedStyle(el).textTransform)).toBe('uppercase');

    // A page without a titled hero keeps the theme's bar.
    await p.goto('/', { waitUntil: 'load' });
    await expect(p.locator('body')).not.toHaveClass(/hiraste-hero-page/);
  });

  test('a hero an editor has hidden leaves the theme title bar on the screens it is hidden on', async () => {
    const ids = [];
    try {
      const hero = (meta) => `<!-- wp:hiraste/section-hero {"title":"Hero title","imageUrl":"list-with-us/hero.jpg","imageAlt":"Aerial view","metadata":${meta}} /-->`;
      // [label, visibility, is the theme bar still there on a desktop, on a phone]
      const cases = [
        ['hidden everywhere', '{"blockVisibility":false}', true, true],
        ['hidden on phones', '{"blockVisibility":{"viewport":{"mobile":false}}}', false, true],
        ['hidden on desktops', '{"blockVisibility":{"viewport":{"desktop":false}}}', true, false],
      ];
      for (const [label, meta, onDesktop, onPhone] of cases) {
        const made = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: `Hidden hero ${label}`, status: 'draft', content: hero(meta) } });
        expect(made.ok()).toBeTruthy();
        const id = (await made.json()).id;
        ids.push(id);
        for (const [width, barStays] of [[1440, onDesktop], [375, onPhone]]) {
          await admin.page.setViewportSize({ width, height: 900 });
          await admin.page.goto(`/?page_id=${id}&preview=true`, { waitUntil: 'load' });
          await expect(admin.page.locator('body'), label).not.toHaveClass(/hiraste-hero-page/);
          // The theme (UiCore) is not on the test site, so stand in for its title bar.
          await admin.page.evaluate(() => {
            const bar = document.createElement('div');
            bar.className = 'uicore-page-title';
            bar.textContent = 'Theme title bar';
            document.body.prepend(bar);
          });
          if (barStays) {
            await expect(admin.page.locator('.uicore-page-title'), `${label} at ${width}`).toBeVisible();
          } else {
            await expect(admin.page.locator('.uicore-page-title'), `${label} at ${width}`).toBeHidden();
          }
        }
      }
    } finally {
      for (const id of ids) {
        await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
      }
    }
  });

  test('has the sections, words and headings from the design', async () => {
    await open();
    const p = admin.page;

    await expect(p.locator('h1')).toHaveCount(1);
    await expect(p.locator('.hiraste-sr h1')).toHaveText('List With Us');
    await expect(p.locator('.hiraste-sr h2')).toHaveText([
      'Great places deserve to be discovered.',
      'So, what makes a great Hirasté property? We’re glad you asked!',
      'Think your place might be a good fit?',
    ]);
    await expect(p.locator('.hiraste-sr__eyebrow')).toHaveText(['List With Us']);
    await expect(p.getByText('Do you have a brilliant place for people to get together? We’d love to hear from you.')).toBeVisible();
    await expect(p.getByText('At Hirasté, we’re bringing together a handpicked collection of independent places to stay')).toBeVisible();

    // Three open points, in order, each with its own bar.
    await expect(p.locator('.hiraste-sr-criteria__title')).toHaveText(['Room for everyone', 'A little something extra', /^Somewhere we['’]d love to stay$/]);
    await expect(p.locator('.hiraste-sr-criteria__bar')).toHaveCount(3);
    await expect(p.getByText('we’re looking for properties that sleep at least 8 guests')).toBeVisible();
    await expect(p.getByText('These aren’t boxes to tick. We’re interested in places that stand out, and we’re always happy to be surprised.')).toBeVisible();
    await expect(p.locator('.hiraste-sr__signoff')).toHaveText('Emma and the Hirasté Team xx');
    await expect(p.getByText('Tell us a little about it using the form below. We’d love to take a look!')).toBeVisible();

    // Destinations and Collections, as on Social Responsibility.
    await expect(p.getByRole('link', { name: 'Destinations' })).toHaveAttribute('href', '/destinations/');
    await expect(p.getByRole('link', { name: 'Collections' })).toHaveAttribute('href', '/collections/');

    // One orange line before every section except the hero.
    await expect(p.locator('.hiraste-sr__line')).toHaveCount(5);

    // Every content picture has a description; the two card pictures are decoration, named by their link.
    const imgs = await p.locator('.hiraste-sr img').evaluateAll((list) => list.map((i) => i.getAttribute('alt')));
    expect(imgs).toHaveLength(4);
    imgs.slice(0, 2).forEach((alt) => expect(alt && alt.length).toBeGreaterThan(5));
    // The layout saves picture paths, not full addresses; every one still loads from the plugin.
    expect(blocksContent).not.toContain('http');
    const loaded = await p.locator('.hiraste-sr img').evaluateAll((list) => list.map((i) => i.naturalWidth));
    loaded.forEach((w) => expect(w).toBeGreaterThan(0));
  });

  test('matches the design measures on desktop', async () => {
    await open(1440);
    const p = admin.page;
    const size = (sel) => p.locator(sel).first().evaluate((e) => {
      const r = e.getBoundingClientRect();
      const c = getComputedStyle(e);
      return { w: Math.round(r.width), h: Math.round(r.height), font: c.fontSize, family: c.fontFamily, color: c.color, bg: c.backgroundColor, border: c.borderTopWidth + ' ' + c.borderTopColor };
    });

    expect((await size('.hiraste-sr-hero')).h).toBe(445);
    expect((await size('.hiraste-sr-criteria__bar'))).toMatchObject({ w: 40, h: 3 });
    const point = await size('.hiraste-sr-criteria__title');
    expect(point.font).toBe('26px');
    expect(point.family).toContain('Merriweather');
    expect(point.color).toBe('rgb(37, 90, 107)');
    const box = await size('.hiraste-sr-form__box');
    expect(box.w).toBe(1280);
    expect(box.bg).toBe('rgb(250, 236, 220)');
    expect(box.border).toBe('1px rgb(37, 90, 107)');
    expect((await size('.hiraste-sr-form__heading')).font).toBe('40px');

    const field = await size('.hiraste-lwu-field--property-name input');
    expect(field.h).toBe(54);
    expect(field.bg).toBe('rgb(247, 242, 236)');
    expect(field.border).toBe('1px rgb(37, 90, 107)');
    const guests = await size('.hiraste-lwu-field--capacity input');
    expect(guests.h).toBe(54);
    const answer = await size('.hiraste-lwu-field--special textarea');
    expect(answer.h).toBeGreaterThanOrEqual(399);
    const button = await size('.srfm-submit-button');
    expect(button).toMatchObject({ w: 257, font: '14px', bg: 'rgb(37, 90, 107)', color: 'rgb(255, 255, 255)' });

    // Two short columns on the left, the long answer in a column on the right.
    const left = await p.locator('.hiraste-lwu-field--property-name').boundingBox();
    const middle = await p.locator('.hiraste-lwu-field--website').boundingBox();
    const right = await p.locator('.hiraste-lwu-field--special').boundingBox();
    expect(middle.x).toBeGreaterThan(left.x + left.width);
    expect(right.x).toBeGreaterThan(middle.x + middle.width);
    expect(Math.abs(middle.y - left.y)).toBeLessThan(2);
    expect(Math.abs(right.y - left.y)).toBeLessThan(2);

    await p.locator('.hiraste-sr-form').screenshot({ path: path.join(SHOTS, 'form-desktop.png') });
    await p.screenshot({ path: path.join(SHOTS, 'page-desktop.png'), fullPage: true });
  });

  test('has the eight fields, the six starred in the design required, and no extras', async () => {
    await open();
    const p = admin.page;
    const form = p.locator('.hiraste-sr-form form.srfm-form');
    await expect(form.locator('.srfm-block-single')).toHaveCount(8);
    await expect(form.locator('.srfm-block-label')).toContainText(['Property name', 'Website', 'Location', 'Guest capacity', 'Your name', 'Email', 'Telephone', 'What makes your place special?']);
    const required = await form.locator('.srfm-block-single').evaluateAll((list) => list.filter((f) => f.querySelector('[aria-required="true"]')).map((f) => f.querySelector('.srfm-block-label').textContent.replace('*', '').trim()));
    expect(required).toEqual(['Property name', 'Location', 'Guest capacity', 'Your name', 'Email', 'What makes your place special?']);
    // Every box has its label, reached by keyboard in reading order.
    const unlabelled = await form.locator('input.srfm-input-common, textarea.srfm-input-common').evaluateAll((list) => list.filter((i) => !i.labels || i.labels.length === 0).length);
    expect(unlabelled).toBe(0);
    await expect(form.locator('select')).toHaveCount(0);
    await expect(form.locator('input[type=checkbox]')).toHaveCount(0);
  });

  test('sends nothing when a required field is empty, and one entry when it is filled in', async ({ browser }) => {
    const found = await admin.context.request.get('/wp-json/wp/v2/sureforms_form?per_page=20&context=edit', { headers: admin.headers });
    const forms = found.ok() ? await found.json() : [];
    const mine = forms.find((f) => f.title && f.title.raw === 'List With Us enquiry');
    expect(mine, 'the form was made').toBeTruthy();
    formId = mine.id;

    // Notifications go to the Hirasté inbox.
    const notes = (mine.meta && mine.meta._srfm_email_notification) || [];
    expect(notes[0].email_to).toBe('hello@hiraste.com');
    expect(notes[0].status).toBe(true);

    const entries = async () => {
      const res = await admin.context.request.get(`/wp-json/sureforms/v1/entries/list?form_id=${formId}&per_page=50`, { headers: admin.headers });
      expect(res.ok()).toBeTruthy();
      return (await res.json()).entries.length;
    };
    const before = await entries();

    // A visitor, not an administrator.
    const visitor = await browser.newContext();
    const vp = await visitor.newPage();
    // The page is a draft; the form shows on a published page, so publish it for the visitor and put it back after.
    await admin.context.request.post(`/wp-json/wp/v2/pages/${pageId}`, { headers: admin.headers, data: { status: 'publish' } });
    try {
      await vp.goto(`/?page_id=${pageId}`, { waitUntil: 'load' });
      const form = vp.locator('.hiraste-sr-form form.srfm-form');
      await expect(form).toBeVisible();

      // Each required field left empty on its own: the form refuses to send and says which one.
      const required = ['property-name', 'location', 'guest-capacity', 'your-name', 'email', 'what-makes-your-place-special'];
      const values = {
        'property-name': 'Test Barn',
        location: 'Somewhere, Devon',
        'guest-capacity': '12',
        'your-name': 'Test Owner',
        email: 'owner@example.com',
        'what-makes-your-place-special': 'A test entry: a lovely barn with a hot tub.',
      };
      const fill = async (skip) => {
        for (const slug of required) {
          const box = form.locator(`[name$="-${slug}"]`);
          await box.fill(skip === slug ? '' : values[slug]);
        }
      };
      for (const skip of required) {
        // A fresh page each time, so one field's leftovers cannot hide another's message.
        await vp.goto(`/?page_id=${pageId}`, { waitUntil: 'load' });
        await expect(form).toBeVisible();
        await fill(skip);
        await form.locator('.srfm-submit-button').click();
        await vp.waitForTimeout(600);
        await expect(form.locator(`.srfm-block-single:has([name$="-${skip}"]) .srfm-error-message`)).toBeVisible();
        await expect(vp.locator('.srfm-success-box.in-page .srfm-success-box-description')).toBeEmpty();
      }
      expect(await entries()).toBe(before);

      // A full, valid entry goes through.
      await fill('');
      await form.locator('[name$="-website"]').fill('https://example.com');
      await form.locator('.srfm-submit-button').click();
      await expect(vp.locator('.srfm-success-box-description')).toContainText('Thank you', { timeout: 30_000 });
      await vp.screenshot({ path: path.join(SHOTS, 'form-sent.png') });
      await expect.poll(entries, { timeout: 20_000 }).toBe(before + 1);
    } finally {
      await admin.context.request.post(`/wp-json/wp/v2/pages/${pageId}`, { headers: admin.headers, data: { status: 'draft' } });
      await visitor.close();
    }
  });

  test('stacks to one column on a phone and a tablet with no sideways scrolling', async () => {
    for (const width of [375, 768]) {
      await open(width);
      const p = admin.page;
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(wide, `no sideways scrolling at ${width}`).toBeLessThanOrEqual(0);

      const points = await p.locator('.hiraste-sr-criteria__item').evaluateAll((list) => list.map((e) => Math.round(e.getBoundingClientRect().x)));
      expect(new Set(points).size).toBe(1);

      // Every field the full width of the form, one to a row, the long answer last before Submit.
      const boxes = await p.locator('.hiraste-sr-form .srfm-form .srfm-block-single').evaluateAll((list) => list.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), cls: e.className }; }));
      expect(boxes).toHaveLength(8);
      expect(new Set(boxes.map((b) => b.x)).size).toBe(1);
      expect(new Set(boxes.map((b) => b.w)).size).toBe(1);
      const ys = boxes.map((b) => b.y);
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
      expect(boxes[7].cls).toContain('hiraste-lwu-field--special');
      const submit = await p.locator('.srfm-submit-button').boundingBox();
      expect(submit.y).toBeGreaterThan(boxes[7].y);

      await p.screenshot({ path: path.join(SHOTS, `page-${width}.png`), fullPage: true });
    }
  });

  test('a page made from the layout is locked: words change, sections and the form number do not', async () => {
    const page = await (await admin.context.request.get(`/wp-json/wp/v2/pages/${pageId}?context=edit`, { headers: admin.headers })).json();
    expect(page.content.raw).toContain('wp:hiraste/section-criteria');
    expect(page.content.raw).toContain('wp:hiraste/section-form');

    // A second layout for a started page: the lock only covers pages that already hold sections, so make a fresh one.
    const made = await admin.context.request.post('/wp-json/wp/v2/pages', {
      headers: admin.headers,
      data: { title: 'List With Us lock check', status: 'draft', content: blocksContent },
    });
    const id = (await made.json()).id;
    try {
      // A non-administrator editor may change the words.
      const editorName = `lwu-editor-${Date.now()}`;
      const user = await admin.context.request.post('/wp-json/wp/v2/users', {
        headers: admin.headers,
        data: { username: editorName, email: `${editorName}@example.com`, password: 'Editor-pass-1234!', roles: ['editor'] },
      });
      expect(user.ok()).toBeTruthy();
      const userId = (await user.json()).id;
      try {
        const ed = await (async () => {
          const ctx = await admin.context.browser().newContext();
          const pg = await ctx.newPage();
          await pg.goto('/wp-login.php');
          await pg.fill('#user_login', editorName);
          await pg.fill('#user_pass', 'Editor-pass-1234!');
          await pg.click('#wp-submit');
          await pg.waitForURL(/wp-admin/, { waitUntil: 'commit' });
          const nonce = await (await ctx.request.get('/wp-admin/admin-ajax.php?action=rest-nonce')).text();
          return { ctx, headers: { 'X-WP-Nonce': nonce } };
        })();
        try {
          const raw = (await (await ed.ctx.request.get(`/wp-json/wp/v2/pages/${id}?context=edit`, { headers: ed.headers })).json()).content.raw;

          // Words: allowed.
          const reworded = raw.replace('Room for everyone', 'Space for everyone');
          const okSave = await ed.ctx.request.post(`/wp-json/wp/v2/pages/${id}`, { headers: ed.headers, data: { content: reworded } });
          expect(okSave.ok()).toBeTruthy();
          expect((await okSave.json()).content.raw).toContain('Space for everyone');

          // The form number: kept as it was.
          const pointed = reworded.replace('wp:hiraste/section-form {', 'wp:hiraste/section-form {"formId":999,');
          const res = await ed.ctx.request.post(`/wp-json/wp/v2/pages/${id}`, { headers: ed.headers, data: { content: pointed } });
          const after = res.ok() ? (await res.json()).content.raw : '';
          expect(after).not.toContain('"formId":999');

          // A section taken out or a point added is refused or put back.
          const without = reworded.replace(/<!-- wp:hiraste\/section-criteria[\s\S]*?\/-->\s*/, '');
          const removed = await ed.ctx.request.post(`/wp-json/wp/v2/pages/${id}`, { headers: ed.headers, data: { content: without } });
          const kept = removed.ok() ? (await removed.json()).content.raw : '';
          expect(kept === '' || kept.includes('wp:hiraste/section-criteria')).toBeTruthy();

          const extra = reworded.replace('"items":[', '"items":[{"title":"Extra","body":"Extra"},');
          const added = await ed.ctx.request.post(`/wp-json/wp/v2/pages/${id}`, { headers: ed.headers, data: { content: extra } });
          const addedRaw = added.ok() ? (await added.json()).content.raw : '';
          expect(addedRaw).not.toContain('"title":"Extra"');
        } finally {
          await ed.ctx.close();
        }
      } finally {
        await admin.context.request.delete(`/wp-json/wp/v2/users/${userId}?force=true&reassign=1`, { headers: admin.headers });
      }
    } finally {
      await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
    }
  });

  test('a new page started from the layout opens with its sections', async () => {
    const res = await admin.context.request.get('/wp-admin/post-new.php?post_type=page&hiraste_layout=list-with-us', { timeout: 60_000 });
    expect(res.ok()).toBeTruthy();
    const html = await res.text();
    expect(html).toMatch(/"title":"List With Us","content":"[^"]*wp:hiraste\\?\/section-hero/);
    expect(html).toMatch(/wp:hiraste\\?\/section-form/);
  });

  test('the fonts are in the head when a section has only its points or only its form', async () => {
    const make = async (title, content) => {
      const res = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title, status: 'draft', content } });
      expect(res.ok()).toBeTruthy();
      return (await res.json()).id;
    };
    const items = [{ title: 'Only a point', body: '' }, { title: '', body: '' }, { title: '', body: '' }];
    const pointsOnly = await make('Points only', `<!-- wp:hiraste/section-criteria ${JSON.stringify({ items })} /-->`);
    const formOnly = await make('Form only', '<!-- wp:hiraste/section-form /-->');
    try {
      for (const id of [pointsOnly, formOnly]) {
        await admin.page.goto(`/?page_id=${id}&preview=true`, { waitUntil: 'load' });
        await expect(admin.page.locator('.hiraste-sr')).toHaveCount(1);
        const inHead = await admin.page.evaluate(() => !!document.head.querySelector('link[href*="fonts.googleapis.com"]'));
        expect(inHead, `fonts in the head for page ${id}`).toBe(true);
      }
    } finally {
      for (const id of [pointsOnly, formOnly]) {
        await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
      }
    }
  });

  // Last: it deletes the form for good and then brings it back, so the site is left as it was found.
  test('a form that was trashed or unpublished is left as it is, not made again', async () => {
    const listForms = async () => {
      const res = await admin.context.request.get('/wp-json/wp/v2/sureforms_form?per_page=50&status=any&context=edit', { headers: admin.headers });
      expect(res.ok()).toBeTruthy();
      return (await res.json()).filter((f) => f.title && f.title.raw === 'List With Us enquiry');
    };
    const before = await listForms();
    expect(before).toHaveLength(1);
    const id = before[0].id;

    try {
      // Unpublished: still one form, and the page tells a signed-in editor what to check.
      await admin.context.request.post(`/wp-json/wp/v2/sureforms_form/${id}`, { headers: admin.headers, data: { status: 'draft' } });
      await admin.page.goto('/wp-admin/', { timeout: 60_000 });
      expect(await listForms()).toHaveLength(1);
      await admin.page.goto(`/?page_id=${pageId}&preview=true`, { waitUntil: 'load' });
      await expect(admin.page.locator('.hiraste-sr-form__notice')).toContainText('published in SureForms');

      // Trashed: not brought back by the next dashboard visit.
      await admin.context.request.delete(`/wp-json/wp/v2/sureforms_form/${id}`, { headers: admin.headers });
      await admin.page.goto('/wp-admin/', { timeout: 60_000 });
      // No new form among the live ones; the old one is still in the Trash.
      expect(await listForms()).toHaveLength(0);
      const trashed = await admin.context.request.get('/wp-json/wp/v2/sureforms_form?per_page=50&status=trash&context=edit', { headers: admin.headers });
      expect((await trashed.json()).map((f) => f.id)).toEqual([id]);

      // Deleted for good: still not made again.
      const gone = await admin.context.request.delete(`/wp-json/wp/v2/sureforms_form/${id}?force=true`, { headers: admin.headers });
      expect(gone.ok()).toBeTruthy();
      await admin.page.goto('/wp-admin/', { timeout: 60_000 });
      expect(await listForms()).toHaveLength(0);
      const emptyTrash = await admin.context.request.get('/wp-json/wp/v2/sureforms_form?per_page=50&status=trash&context=edit', { headers: admin.headers });
      expect(await emptyTrash.json()).toHaveLength(0);

      // An administrator can ask for it again, and gets exactly one new form.
      const again = await admin.context.request.post('/wp-json/sl-esf/v1/list-with-us-form', { headers: admin.headers });
      expect(again.ok()).toBeTruthy();
      expect((await again.json()).made).toBe(true);
      expect(await listForms()).toHaveLength(1);
      const twice = await admin.context.request.post('/wp-json/sl-esf/v1/list-with-us-form', { headers: admin.headers });
      expect((await twice.json()).made).toBe(false);
      expect(await listForms()).toHaveLength(1);
    } finally {
      // Leave the site with a published form whatever happened above, so the suite can run again on it.
      const left = await admin.context.request.get(`/wp-json/wp/v2/sureforms_form/${id}?context=edit`, { headers: admin.headers });
      if (left.ok()) {
        await admin.context.request.post(`/wp-json/wp/v2/sureforms_form/${id}`, { headers: admin.headers, data: { status: 'publish' } });
      } else {
        await admin.context.request.post('/wp-json/sl-esf/v1/list-with-us-form', { headers: admin.headers });
      }
    }
  });
});
