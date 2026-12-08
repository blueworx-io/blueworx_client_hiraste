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

  test('sits where Figma has it on desktop: lines, gaps, form box, fields and band', async () => {
    await open(1440);
    const p = admin.page;
    // Everything is measured in px from the top of the hero, as the design is.
    const m = await p.evaluate(() => {
      const hero = document.querySelector('.hiraste-sr-hero').getBoundingClientRect().top + window.scrollY;
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top + window.scrollY - hero, bottom: r.bottom + window.scrollY - hero, left: r.left, right: r.right, w: r.width, h: r.height };
      };
      const one = (sel) => box(document.querySelector(sel));
      const style = (sel, prop) => getComputedStyle(document.querySelector(sel))[prop];
      const label = document.querySelector('.hiraste-lwu-field--property-name .srfm-block-label');
      const word = document.createRange();
      word.setStart(label.firstChild, 0);
      word.setEnd(label.firstChild, label.firstChild.textContent.trimEnd().length);
      return {
        lines: [...document.querySelectorAll('.hiraste-sr__line')].map(box),
        heroImage: style('.hiraste-sr-hero__image', 'objectPosition'),
        photo: one('.hiraste-sr-photo__image'),
        heading: one('.hiraste-sr-criteria__heading'),
        headingLines: Math.round(one('.hiraste-sr-criteria__heading').h / parseFloat(style('.hiraste-sr-criteria__heading', 'lineHeight'))),
        list: one('.hiraste-sr-criteria__list'),
        bar: one('.hiraste-sr-criteria__bar'),
        title: one('.hiraste-sr-criteria__title'),
        closing: one('.hiraste-sr-criteria__closing'),
        signoff: one('.hiraste-sr__signoff'),
        formBox: one('.hiraste-sr-form__box'),
        formHeading: one('.hiraste-sr-form__heading'),
        formIntro: one('.hiraste-sr-form__intro'),
        name: one('.hiraste-lwu-field--property-name'),
        nameInput: one('.hiraste-lwu-field--property-name input'),
        website: one('.hiraste-lwu-field--website'),
        special: one('.hiraste-lwu-field--special'),
        area: one('.hiraste-lwu-field--special textarea'),
        submit: one('.srfm-submit-button'),
        band: one('.hiraste-sr-cards__band'),
        cards: one('.hiraste-sr-cards__list'),
        radius: ['.hiraste-lwu-field--property-name input', '.hiraste-lwu-field--capacity input', '.hiraste-lwu-field--special textarea', '.srfm-submit-button'].map((sel) => style(sel, 'borderTopLeftRadius')),
        labelWeight: style('.hiraste-lwu-field--property-name .srfm-block-label', 'fontWeight'),
        labelLine: style('.hiraste-lwu-field--property-name .srfm-block-label', 'lineHeight'),
        labelGap: Math.round(box(document.querySelector('.hiraste-lwu-field--property-name input')).top - box(label).bottom),
        labelColor: style('.hiraste-lwu-field--property-name .srfm-block-label', 'color'),
        starColor: style('.hiraste-lwu-field--property-name .srfm-required', 'color'),
        starGap: document.querySelector('.hiraste-lwu-field--property-name .srfm-required').getBoundingClientRect().left - word.getBoundingClientRect().right,
        resize: style('.hiraste-lwu-field--special textarea', 'resize'),
        buttonSpacing: style('.srfm-submit-button', 'letterSpacing'),
        buttonPadding: style('.srfm-submit-button', 'padding'),
        pageEnd: box(document.querySelector('.hiraste-sr-cards__band')).bottom,
      };
    });
    const near = (value, want, why) => expect(Math.abs(value - want), why + ' (got ' + value.toFixed(1) + ', want ' + want + ')').toBeLessThanOrEqual(1.5);

    expect(m.heroImage).toBe('50% 25%');
    // Orange lines: under the hero, over the top and bottom of the wide photo, and over the top of the band.
    [372, 872, 1356, null, 3163].forEach((top, i) => top !== null && near(m.lines[i].top, top, 'line ' + i + ' top'));
    near(m.lines[0].bottom, 532, 'line under the hero');
    expect(m.lines[1].bottom).toBeGreaterThan(m.photo.top);
    near(m.photo.top, 941, 'wide photo top');
    expect(m.lines[2].top).toBeLessThan(m.photo.bottom);
    near(m.photo.bottom, 1434, 'wide photo bottom');
    expect(m.lines[4].bottom).toBeGreaterThan(m.band.top);
    near(m.band.top, 3237, 'band top');

    // Gaps around the three points.
    near(m.heading.top - m.lines[2].bottom, 51, 'line to heading');
    expect(m.headingLines).toBe(1);
    near(m.list.top - m.heading.bottom, 56, 'heading to columns');
    near(m.title.top - m.bar.bottom, 16, 'bar to title');
    near(m.closing.top - m.list.bottom, 60, 'columns to closing line');
    near(m.signoff.top - m.closing.bottom, 40, 'closing line to sign-off');
    near(m.lines[3].top - m.signoff.bottom, 48, 'sign-off to next line');
    const intro = await p.locator('.hiraste-sr-intro .hiraste-sr__eyebrow').evaluate((e) => e.getBoundingClientRect().top + window.scrollY - document.querySelector('.hiraste-sr-hero').getBoundingClientRect().top - window.scrollY);
    near(intro - m.lines[0].bottom, 41, 'line to LIST WITH US');

    // The form box.
    near(m.formBox.h, 760, 'form box height');
    near(m.formHeading.top - m.formBox.top, 34, 'box top to heading');
    near(m.formIntro.top - m.formHeading.bottom, 29, 'heading to intro');
    near(m.name.top - m.formIntro.bottom, 40, 'intro to first labels');
    near(m.name.left - m.formBox.left, 44, 'fields inset');
    near(m.name.w, 308, 'left column width');
    near(m.website.left - m.name.right, 20, 'column gap');
    near(m.special.left - m.website.right, 62, 'gap before the long answer');
    near(m.special.w, 494, 'long answer width');
    near(m.special.right - m.name.left, 1192, 'fields width');
    near(m.area.h, 399, 'long answer height');
    near(m.submit.top - m.area.bottom, 50, 'long answer to Submit');
    near(m.submit.h, 44, 'Submit height');
    near(m.formBox.bottom - m.submit.bottom, 56, 'Submit to box bottom');
    expect(m.buttonSpacing).toBe('0.7px');
    expect(m.buttonPadding).toBe('12px 32px');

    // Fields: square, regular labels 8px above the box, the star in the label's colour straight after the word.
    m.radius.forEach((r) => expect(r).toBe('0px'));
    expect(m.labelWeight).toBe('400');
    expect(m.labelLine).toBe('25.6px');
    expect(m.labelGap).toBe(8);
    expect(m.starColor).toBe(m.labelColor);
    expect(m.labelColor).toBe('rgb(37, 90, 107)');
    expect(Math.abs(m.starGap)).toBeLessThan(1);
    expect(m.resize).toBe('none');

    // The sand band: 151px above the cards, 185px below.
    near(m.cards.top - m.band.top, 151, 'band top to cards');
    near(m.band.bottom - m.cards.bottom, 185, 'cards to band bottom');
    near(m.pageEnd, 3957, 'hero top to band bottom');
  });

  test('the point titles and the text below them use the same curly apostrophe, and no photo has a hover title', async () => {
    await open(1440);
    const p = admin.page;
    await expect(p.locator('.hiraste-sr-criteria__title').nth(2)).toHaveText('Somewhere we\u2019d love to stay');
    const titles = await p.locator('.hiraste-sr img').evaluateAll((list) => list.map((i) => i.getAttribute('title')));
    expect(titles).toHaveLength(4);
    titles.forEach((t) => expect(t).toBeNull());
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

  test('a photo description that looks like title=... is left whole, and with no wide photo the next line stays in its normal place', async () => {
    const photoBlock = /<!-- wp:hiraste\/section-photo [^]*?\/-->/;
    const made = [];
    const makePage = async (content) => {
      const res = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: 'Photo check', status: 'draft', content } });
      expect(res.ok()).toBeTruthy();
      const id = (await res.json()).id;
      made.push(id);
      return id;
    };
    try {
      const tricky = blocksContent.replace(/"imageAlt":"An aerial view[^"]*"/, '"imageAlt":"A lake title=Castle name"');
      expect(tricky).not.toBe(blocksContent);
      const withAlt = await makePage(tricky);
      await admin.page.setViewportSize({ width: 1440, height: 900 });
      await admin.page.goto(`/?page_id=${withAlt}&preview=true`, { waitUntil: 'load' });
      const photo = admin.page.locator('.hiraste-sr-photo__image');
      await expect(photo).toHaveAttribute('alt', 'A lake title=Castle name');
      expect(await photo.getAttribute('title')).toBeNull();

      // No wide photo: the line before the points sits at the top of its own section, not pulled up over the intro.
      expect(blocksContent).toMatch(photoBlock);
      const noPhoto = await makePage(blocksContent.replace(photoBlock, ''));
      await admin.page.goto(`/?page_id=${noPhoto}&preview=true`, { waitUntil: 'load' });
      await expect(admin.page.locator('.hiraste-sr-photo')).toHaveCount(0);
      const gap = await admin.page.evaluate(() => {
        const section = document.querySelector('.hiraste-sr-criteria');
        const line = section.querySelector('.hiraste-sr__line');
        return line.getBoundingClientRect().top - section.getBoundingClientRect().top;
      });
      expect(gap).toBe(0);
    } finally {
      for (const id of made) {
        await admin.context.request.delete(`/wp-json/wp/v2/pages/${id}?force=true`, { headers: admin.headers });
      }
    }
  });

  test('a new form has a plain Telephone box that still opens the phone keypad (built fresh, the saved form is left as it is)', async () => {
    // A site that already holds a form made by an older plugin keeps that form's Phone Number field on purpose, so this
    // makes a throwaway form from today's definition and shows it on a second page.
    const definition = await admin.context.request.get('/wp-json/sl-esf/v1/list-with-us-form', { headers: admin.headers });
    expect(definition.ok()).toBeTruthy();
    const { fields } = await definition.json();
    expect(fields).not.toContain('wp:srfm/phone');
    let freshId = 0;
    let otherId = 0;
    // Cleanup is in place before anything is made, so a failure part-way leaves nothing published.
    try {
      const fresh = await admin.context.request.post('/wp-json/wp/v2/sureforms_form', { headers: admin.headers, data: { title: 'Telephone check', status: 'publish', content: fields } });
      const freshBody = await fresh.json();
      freshId = freshBody.id || 0;
      expect(fresh.ok()).toBeTruthy();
      const withFresh = blocksContent.replace('wp:hiraste/section-form {', `wp:hiraste/section-form {"formId":${freshId},`);
      const other = await admin.context.request.post('/wp-json/wp/v2/pages', { headers: admin.headers, data: { title: 'Telephone check page', status: 'draft', content: withFresh } });
      const otherBody = await other.json();
      otherId = otherBody.id || 0;
      expect(other.ok()).toBeTruthy();
      await admin.page.setViewportSize({ width: 1440, height: 900 });
      await admin.page.goto(`/?page_id=${otherId}&preview=true`, { waitUntil: 'load' });
      const form = admin.page.locator('.hiraste-sr-form form.srfm-form');
      await expect(form).toBeVisible();
      await expect(form.locator('input[name$="-telephone"]')).toHaveCount(1);
      await expect(form.locator('.iti, .iti__flag, .iti__selected-dial-code')).toHaveCount(0);
      const phone = form.locator('.hiraste-lwu-field--telephone input.srfm-input-common');
      await expect(phone).toHaveCount(1);
      await expect(phone).toHaveValue('');
      await expect(phone).toHaveAttribute('type', 'text');
      await expect(phone).toHaveAttribute('inputmode', 'tel');
      await expect(phone).toHaveAttribute('autocomplete', 'tel');
      // The other text boxes are left alone.
      await expect(form.locator('.hiraste-lwu-field--name input.srfm-input-common')).not.toHaveAttribute('inputmode', /.*/);
    } finally {
      if (otherId) {
        await admin.context.request.delete(`/wp-json/wp/v2/pages/${otherId}?force=true`, { headers: admin.headers });
      }
      if (freshId) {
        await admin.context.request.delete(`/wp-json/wp/v2/sureforms_form/${freshId}?force=true`, { headers: admin.headers });
      }
    }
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
