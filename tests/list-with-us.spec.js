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

  test('shares the title-bar and sentence-case fixes with Social Responsibility', async () => {
    await open();
    const p = admin.page;
    await expect(p.locator('body')).toHaveClass(/hiraste-layout-page/);
    await p.evaluate(() => {
      document.body.insertAdjacentHTML('afterbegin', '<div class="uicore-page-title"><h1>List With Us</h1></div>');
      const style = document.createElement('style');
      style.textContent = 'body h2:not(.x):not(.y) { text-transform: uppercase; }';
      document.head.appendChild(style);
    });
    await expect(p.locator('.uicore-page-title')).toBeHidden();
    const transforms = await p.locator('.hiraste-sr h2').evaluateAll((list) => list.map((e) => getComputedStyle(e).textTransform));
    expect(transforms.length).toBeGreaterThan(0);
    transforms.forEach((t) => expect(t).toBe('none'));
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
    // The number box's edge is drawn by its wrapper.
    const guests = await size('.hiraste-lwu-field--capacity .srfm-input-content');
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

  // Figma file OWDHiiWviwy7Bx4MsV6kLz, frame 8:5494: positions in px from the top of the hero at 1440 wide.
  // Gaps set by the layout are exact; positions that follow wrapped words get a few px either way.
  test('places every section and form part where the Figma frame has it', async () => {
    await open(1440);
    const p = admin.page;
    const m = await p.evaluate(() => {
      const top0 = document.querySelector('.hiraste-sr-hero').getBoundingClientRect().top;
      const r = (el) => { const b = el.getBoundingClientRect(); return { y: Math.round(b.top - top0), b: Math.round(b.bottom - top0), x: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height) }; };
      const q = (s) => r(document.querySelector(s));
      const label = document.querySelector('.hiraste-lwu-field--property-name .srfm-block-label');
      const star = label.querySelector('.srfm-required');
      const tel = document.querySelector('.hiraste-lwu-field--telephone');
      const answer = document.querySelector('.hiraste-lwu-field--special textarea');
      const button = document.querySelector('.srfm-submit-button');
      return {
        heroCrop: getComputedStyle(document.querySelector('.hiraste-sr-hero__image')).objectPosition,
        lines: [...document.querySelectorAll('.hiraste-sr__line')].map(r),
        eyebrow: q('.hiraste-sr-intro .hiraste-sr__eyebrow'),
        photo: q('.hiraste-sr-photo__image'),
        pointsHeading: q('.hiraste-sr-criteria .hiraste-sr__heading'),
        points: q('.hiraste-sr-criteria__list'),
        bar: q('.hiraste-sr-criteria__bar'),
        pointTitle: q('.hiraste-sr-criteria__title'),
        closing: q('.hiraste-sr-criteria__closing'),
        signoff: q('.hiraste-sr-criteria .hiraste-sr__signoff'),
        box: q('.hiraste-sr-form__box'),
        formHeading: q('.hiraste-sr-form__heading'),
        formIntro: q('.hiraste-sr-form__intro'),
        fields: Object.fromEntries([...document.querySelectorAll('.hiraste-lwu-field')].map((f) => [f.className.match(/hiraste-lwu-field--([\w-]+)/)[1], r(f)])),
        boxes: [...document.querySelectorAll('.hiraste-lwu-field .srfm-input-common')].map((i) => ({ ...r(i), radius: getComputedStyle(i).borderRadius })),
        answer: { ...r(answer), resize: getComputedStyle(answer).resize },
        labelStyle: { weight: getComputedStyle(label).fontWeight, line: getComputedStyle(label).lineHeight, gap: Math.round(document.querySelector('.hiraste-lwu-field--property-name input').getBoundingClientRect().top - label.getBoundingClientRect().bottom), text: label.textContent.replace(/\s+/g, ' ').trim(), starGap: (() => { const t = [...label.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); const rg = document.createRange(); rg.selectNodeContents(t); const w = rg.getBoundingClientRect(); const s = star.getBoundingClientRect(); return { x: Math.round(s.left - w.right), y: Math.round(s.top - w.top) }; })() },
        star: getComputedStyle(star).color,
        tel: { picker: !!tel.querySelector('.iti, .iti__country-container'), type: tel.querySelector('input').type },
        button: { ...r(button), spacing: getComputedStyle(button).letterSpacing },
        band: q('.hiraste-sr-cards__band'),
        cards: q('.hiraste-sr-cards__list'),
        titles: [...document.querySelectorAll('.hiraste-sr img')].map((i) => i.getAttribute('title')),
      };
    });
    const near = (actual, expected, what, slack = 3) => expect(Math.abs(actual - expected), `${what}: ${actual}, design ${expected}`).toBeLessThanOrEqual(slack);

    // 1. Hero photo cropped to show the whole castle tower.
    expect(m.heroCrop).toBe('50% 25%');

    // 2. The orange lines: under the hero, over the wide photo's top and bottom, over the sand band's top.
    near(m.lines[0].y, 372, 'line under the hero', 0);
    near(m.lines[1].y, 872, 'line above the wide photo');
    near(m.photo.y - m.lines[1].y, 69, 'wide photo starts down its line', 1);
    near(m.photo.b - m.lines[2].y, 78, 'next line runs over the photo bottom', 1);
    near(m.band.y - m.lines[4].y, 74, 'sand band starts down its line', 1);

    // 3. Gaps.
    near(m.eyebrow.y - m.lines[0].b, 41, 'line to LIST WITH US', 1);
    near(m.pointsHeading.y - m.lines[2].b, 51, 'line to the points heading', 1);
    expect(m.pointsHeading.h, 'the points heading fits on one line').toBeLessThan(50);
    near(m.points.y - m.pointsHeading.b, 56, 'heading to the points', 1);
    near(m.pointTitle.y - m.bar.b, 16, 'bar to point title', 1);
    near(m.closing.y - m.points.b, 60, 'points to the closing line', 1);
    near(m.signoff.y - m.closing.b, 40, 'closing line to sign-off', 1);
    near(m.lines[3].y - m.signoff.b, 48, 'sign-off to the next line', 1);

    // 4. No hover title on the photos.
    m.titles.forEach((t) => expect(t || '').toBe(''));

    // 5. The form box.
    expect(m.box.h).toBe(760);
    near(m.formHeading.y - m.box.y, 34, 'box top to heading', 1);
    near(m.formIntro.y - m.formHeading.b, 29, 'heading to intro', 1);
    near(m.fields['property-name'].y - m.formIntro.b, 40, 'intro to the first labels', 1);

    // 6. The field grid: 44px in, 1192px across, 308 + 20 + 308, then the answer box 62px on.
    near(m.fields['property-name'].x - m.box.x, 44, 'fields start inside the box', 0);
    expect(m.fields['property-name'].w).toBe(308);
    near(m.fields.website.x - (m.fields['property-name'].x + 308), 20, 'gap between the left columns', 0);
    near(m.fields.special.x - (m.fields.website.x + 308), 62, 'gap before the answer box', 0);
    expect(m.fields.special.w).toBe(494);
    near(m.fields.special.x + m.fields.special.w - m.fields['property-name'].x, 1192, 'fields span', 0);
    near(m.fields.location.y - m.fields['property-name'].y, 115, 'one field row to the next', 1);
    near(m.answer.h, 399, 'answer box height', 1);

    // 7. Square boxes, regular labels 8px above them, the star in the label colour straight after the word.
    m.boxes.forEach((b) => expect(b.radius).toBe('0px'));
    expect(m.answer.resize).toBe('none');
    expect(m.labelStyle).toMatchObject({ weight: '400', line: '25.6px', gap: 8, text: 'Property name *' });
    // SureForms writes a space before the star; it shows straight after the word on the same line.
    expect(Math.abs(m.labelStyle.starGap.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.labelStyle.starGap.y)).toBeLessThanOrEqual(2);
    expect(m.star).toBe('rgb(37, 90, 107)');

    // 8. Telephone is a plain box with no country picker.
    expect(m.tel).toEqual({ picker: false, type: 'text' });

    // 9. Submit: 44px tall, 50px under the answer box, 56px from the box bottom.
    expect(m.button).toMatchObject({ w: 257, h: 44, spacing: '0.7px' });
    near(m.button.y - m.answer.b, 50, 'answer box to Submit', 1);
    near(m.box.b - m.button.b, 56, 'Submit to the box bottom', 1);

    // 10. Destinations / Collections band.
    near(m.cards.y - m.band.y, 151, 'band top to the cards', 0);
    near(m.band.b - m.cards.b, 185, 'cards to the band bottom', 0);
    near(m.band.b, 3957, 'page height to the end of the band', 12);
  });

  test('moves the crop on a List With Us hero saved before the design change', async () => {
    const older = blocksContent.replace(/,"imagePosition":"50% 25%"/, '');
    expect(older).not.toContain('imagePosition');
    const made = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: 'Older List With Us', status: 'draft', content: older } });
    const id = (await made.json()).id;
    try {
      await admin.page.goto(`/?page_id=${id}&preview=true`, { waitUntil: 'load' });
      await expect(admin.page.locator('.hiraste-sr-hero__image')).toHaveCSS('object-position', '50% 25%');
    } finally {
      await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
    }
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
