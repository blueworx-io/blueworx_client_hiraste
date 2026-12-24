# Hiraste Conversion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move hiraste.com off Elementor, Elementor Pro, Element Pack Pro, the three UiCore plugins, the UiCore Pro theme, ACF PRO, SureDash and the BlueWorx Labs WordPress Enhancements plugin, onto the BlueWorx Enhance theme, without losing any page, listing or piece of data.

**Architecture:** Three places change. The Hiraste plugin (this repo) takes over everything only Hiraste needs: the property, unit and review types, their fields, the search, the property page and the Favourites tab. The Enhance theme (blueworx_labs_wordpress_theme) gets the generic pieces: the blog look and the security headers. The site itself is rebuilt on staging from standard blocks, Spectra and SureForms, then moved to live.

**Tech Stack:** WordPress plugin (PHP, plain JS/CSS, no build step), the foundation's page editor and admin design system, Playwright against the foundation's local WordPress (`npm run wp:up`, then `npm test`).

**Spec:** Forge card wrk_0662cf919c442df3c4ef72eb7b "Client Conversion: Hiraste", Luke's decisions of 23 Dec 2026 (below), the foundation's `docs/recipe-book.md` ("Building WordPress pages from blocks") and `approved-plugins.json`.

## Decisions already made (Luke, 23 Dec 2026)

- Coming off: ACF PRO, BlueWorx Labs | WordPress Enhancements, SureDash, Element Pack Pro, Elementor, Elementor Pro, UiCore Animate, UiCore Elements, UiCore Framework, UiCore Pro theme.
- Staying: Cloudinary (most images are served from it), SureForms Business, SureRank Business, SureCart, Spectra Blocks and Pro, Object Cache Pro, Forge client.
- Nothing from ACF is lost: 17 properties, 148 units, 89 reviews, 34 amenities, 20 collections, 8 destinations, every field, and the user fields.
- The plugin's built-in search results and listing pages replace the Elementor ones.
- The blog is built in the Enhance theme, not this plugin.
- Sign-up is a SureForms registration form on a page.
- All work happens on staging (wordpress-1515500-6852852.cloudwaysapps.com) first.

- Go-live repeats the rehearsed steps on live (not a push from staging), with a content freeze only on the day.
- The two old drafts (List with us, Social Responsibility) and Sample Page are binned at go-live.

## Global Constraints

- Page build order: standard blocks, then Spectra Blocks, then Spectra Pro, then site CSS, then (last) a generic theme block. No page builders. Pages locked after building.
- All forms are SureForms. No site JavaScript: anything needing JS lives in this plugin or the theme.
- Site CSS: theme named styles only, no typed-in values, no `!important`, every class prefixed `hr-`.
- Every old address keeps working: same slugs for pages, `/property/<slug>/`, `/properties/`, `/unit/<slug>/`, `/review/<slug>/`, `/collection/<slug>/`, `/destinations/<slug>/`, `/amenities/<slug>/`, and the blog posts.
- Data stays where ACF put it: same meta keys, same stored shapes. Nothing is copied or renamed.
- Plugin folder stays `blueworx_hiraste_enhancements`; zip is `blueworx-client-hiraste-<version>.zip` built with bsdtar, one level above the repo.
- Each pull request bumps the plugin version and adds a `changelog.d/` fragment.
- Live-site changes follow the snapshot, dry run, check and restore rules in Luke's CLAUDE.md.

## Review Focus

1. A unit linked to a property from the unit's side must appear on the property, and the reverse. Pinned in Task 3.
2. A property saved in the new editor must keep its gallery order and every untouched field byte-for-byte. Pinned in Task 4.
3. A term or user field saved before the switch (ACF's string IDs) must read the same after it. Pinned in Task 2.
4. Rewrite rules must be refreshed when the plugin takes over the types, or every listing address 404s. Pinned in Task 1.
5. A signed-out visitor pressing Favourite must be sent to sign in, not lose the click silently. To be pinned in Phase 3's plan (Favourites tab).

---

## The phases

Each phase is its own pull request (or set of site changes) and can be checked on its own. Phase 1 is planned in full below because it carries the biggest risk and everything else depends on it. Phases 2 and 3 get their own detailed plans when they start, from the scope written here.

### Phase 1: The plugin takes over from ACF (this repo, detailed below)

Types, categories and fields registered by the plugin with ACF's exact settings; every `get_field` replaced; the unit-to-property link kept both ways; edit screens on the shared page editor. Done when ACF PRO can be switched off on staging and nothing on the site or in the admin changes.

### Phase 2: Theme gaps (blueworx_labs_wordpress_theme)

- Port "Browser security headers" (added to the plugin on 22 Dec) so the theme's feature-sync check passes.
- Done 24 Dec on theme branch feature/security-headers (2.51.0, not pushed): security headers ported.
- Blog look, generic for every site: post cards with picture, category, title, excerpt, author and read time (live shows category, title, excerpt, author, read time, 12 to a page); page numbers; a reading progress bar on single posts. The theme already draws the blog list (picture, date, title, excerpt), posts, categories and search.
- 404 already exists in the theme. Pages no longer print their title (theme 2.50.0), so each rebuilt page carries its own H1 in its blocks.
- Confirm the sign-in page works as the replacement for SureDash's "Portal Login" (remember me, forgotten password, link to the sign-up page).

### Phase 3: Replace the Elementor features (this repo)

- Advanced search form block (replaces the `sl_esf_search_form` widget, used on Home, Advanced Search and the search results).
- Amenities block (icon and name list, replaces `sl_esf_property_amenities`).
- Related reviews and related units blocks, grid or carousel (replace `sl_esf_property_related_items`).
- Unit details pop-up as a block-based dialog drawn by this plugin (replaces Elementor popup 1374 and template 1353).
- Single property template: gallery, tagline, location, pricing, descriptions, Plan Your Stay, Directions, Team, units, reviews, amenities, map, booking link, favourite button, related properties.
- Collections and Destinations grid block (replaces the `loop-grid` of terms) and the Home page carousels.
- Switch on the built-in search results, listing and related templates.
- Favourites tab in the customer dashboard through the theme's `blueworx_store_views` filter, replacing SureDash's Favourites space and the Saved Items page's content.
- Remove the Elementor-only code (widgets, divider swap, loop-grid hiding, template helpers) and rename the plugin's description, once Phase 5 is live.

### Phase 4: Build on staging (site work)

1. Snapshot staging (Cloudways backup).
2. Install the Phase 1 and 3 plugin releases.
3. Switch off BlueWorx Labs | WordPress Enhancements, switch on the Enhance theme, turn on Site styles, check the settings carried across.
4. Design: map the colours and fonts to the theme's named styles (the plugin already hosts the fonts). Fonts: Merriweather (headings), Nunito Sans (body), Square Peg (accent script). Colours: teal #255A6B, orange #E7A349, mint #A4C7C4, dark #1E2328, cream #FAF5EB, band #FAECDC. Buttons have square corners. Figma (file OWDHiiWviwy7Bx4MsV6kLz) is desktop only and names teal "primary"; live UiCore names orange "primary": follow the theme's role names.
5. Header in Spectra Pro: sticky, shrinks on scroll, transparent over the hero, mobile drawer, Register, Login and Search (desktop and mobile sets). Figma draws a left hamburger with an off-canvas menu on desktop too; live has a normal menu. Shared footer: menus, five social icons (links to come from Luke), copyright without the uicore.co link, the Destinations and Collections picture cards on About Us, Property Requirements and Social Responsibility only.
6. Rebuild the 11 Elementor pages from blocks, in build order, then lock each: Home, About Us, Advanced Search, Collections, Destinations, Contact Us, Data/Privacy enquiry, General Feedback, Press and media, Property Requirements, Forge (check it is only the Forge shortcode).
7. Check the 12 block pages inside the new theme: List with us, Social Responsibility, Saved Items, Terms, Privacy, Shop, Checkout, Dashboard, Thank you, Blog (theme's blog from Phase 2).
Also from the audit: the decorative connector lines between sections (an `hr-` separator), Home's "why us?" three icon boxes and the quote picture, the "Hide Property" wording on About Us and Home (no such feature: change the words), Additional CSS cleanup (keep the advanced search rules, drop the Elementor and SureDash ones).
8. Sign-up page with the SureForms registration form (first name, last name, username, email, password, "I accept the Terms and Conditions"); point `/portal-login/`, `/portal-register/` and `/portal/favourites/` at their replacements.
9. Switch off SureDash, Elementor Pro, Elementor, Element Pack Pro, UiCore Animate, UiCore Elements, UiCore Framework (ACF PRO is already off from Phase 1). Delete them, and the UiCore Pro theme, only after Phase 5 passes.

### Phase 5: Check staging

- Every address from the URL list (all pages, 17 properties, 148 units, 89 reviews, 62 category pages, 22 posts, the archives, search) answers 200 at the same address.
- Side-by-side look at desktop and phone against live for every page and one of each template.
- Both forms submit; sign-up creates an account; sign-in works; Favourites saves and shows in the dashboard.
- Images still come from Cloudinary.
- SureRank titles and descriptions unchanged; PageSpeed at least as good as live.
- Jess reviews.

### Phase 6: Go live

By the method Luke picks above. Snapshot live first, compare after, restore the snapshot first if anything goes wrong.

---

## Phase 1 in detail

### File structure

- Create `includes/class-sl-esf-content-types.php`: registers the three types and three categories with ACF's settings, only when nothing else has.
- Create `includes/class-sl-esf-fields.php`: the one list of fields (`SL_ESF_Fields::MAP`), their registration with WordPress, and the reader `sl_esf_field()` every feature uses.
- Create `includes/class-sl-esf-unit-link.php`: keeps `select_units` and `unit_property` in step.
- Create `includes/class-sl-esf-editors.php`: the property, unit and review edit screens on the shared page editor; category and user fields on WordPress's own screens.
- Copy in `blueworx-page-editor/` from the foundation's `.claude/skills/blueworx-admin-design/editor/` (vendored, never edited here).
- Modify `sl-elementor-search-form.php` (load the new files), `includes/class-sl-esf-related-widget.php`, `class-sl-esf-unit-property-backfill.php`, `class-sl-esf-favourites.php`, `class-sl-esf-amenities-widget.php`, `class-sl-esf-property-map.php` (use `sl_esf_field()`).
- Tests: `tests/content-types.spec.js`, `tests/fields.spec.js`, `tests/unit-link.spec.js`, `tests/editors.spec.js`, each with its own set-up mu-plugin as `tests/property-templates.spec.js` does.

### The field list (read from staging's ACF, 23 Dec 2026)

Property: `google_map_link` url, `road_details` text, `rail_description` text, `air_details` text, `image_gallery` gallery, `tagline` text, `location` text, `booking_link` url, `pricing_overview` text, `short_description` textarea, `description` wysiwyg, `total_units` number, `total_guests` number, `total_bedrooms` number, `stay_details` wysiwyg, `room_image` image, `room_description` wysiwyg, `activity_image` image, `activity_description` wysiwyg, `location_image` image, `location_description` wysiwyg, `property_has_reviews` select, `select_reviews` reviews (many), `team_image` image, `team_description` wysiwyg, `property_has_units` select, `select_units` units (many, two-way).

Unit: `unit_property` property (one, two-way), `unit_description` wysiwyg, `unit_gallery` gallery, `total_rooms`, `total_guests`, `total_bedrooms`, `total_bathrooms` numbers.

Review: `review_copy` textarea, `first_name`, `last_name`, `location` text.

Amenities, collections, destinations (term meta): `featured_image` image, `short_description` textarea, `secondary_description` textarea.

Users: `favourites` properties (many), `contact_number` text, `profile_image` image.

Stored shapes: galleries and "many" links are a serialized array of ID strings; images and "one" links are an ID string; numbers are strings; the rest is text. The two `*_has_*` selects store the chosen option value as text.

### Task 1: Register the types and categories

**Files:**
- Create: `includes/class-sl-esf-content-types.php`
- Modify: `sl-elementor-search-form.php` (require and instantiate in `init()`)
- Test: `tests/content-types.spec.js`

**Interfaces:**
- Produces: `SL_ESF_Content_Types::POST_TYPES` and `::TAXONOMIES` (slug => args arrays); `SL_ESF_Content_Types::registered(): string[]` (slugs this plugin registered on this request).

- [ ] **Step 1: Write the failing tests**

`registers the six with ACF's settings`: on the test site (no ACF), `GET /wp-json/wp/v2/types/property` has `has_archive: "properties"`, `rest_base: "property"`, supports `title`, `thumbnail`, `custom-fields`, taxonomies `amenities, collections, destinations`; `unit` and `review` have `has_archive: false`; `GET /wp-json/wp/v2/taxonomies/amenities` has types `property, unit`, `hierarchical: false`.

`keeps every old address`: a property `villa-1` answers 200 at `/property/villa-1/`, the archive at `/properties/`, a unit at `/unit/<slug>/`, a review at `/review/<slug>/`, a collection term at `/collection/<slug>/`, destinations at `/destinations/<slug>/`, amenities at `/amenities/<slug>/`.

`stands aside while ACF registers them`: with a set-up mu-plugin that registers `property` itself with label `ACF Properties`, the REST type's name is still `ACF Properties`.

`refreshes addresses on takeover`: after removing that mu-plugin, `/property/villa-1/` answers 200 on the very next request (no manual permalink save).

- [ ] **Step 2: Run them and see them fail**

Run: `npm run wp:up` then `npx playwright test tests/content-types.spec.js --workers=1`
Expected: FAIL (types not registered).

- [ ] **Step 3: Implement `SL_ESF_Content_Types`**

On `init` priority 99, register each type and category not already registered, with the labels, icons (`dashicons-admin-home`, `dashicons-admin-post`, `dashicons-welcome-write-blog`), supports and REST settings above; rewrite slugs `property`, `unit`, `review`, `collection` (singular, as live), `destinations`, `amenities`. Store the list it registered in option `sl_esf_registered_types`; when the list differs from last time, call `flush_rewrite_rules( false )` once.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npx playwright test tests/content-types.spec.js --workers=1`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

`git commit -m "Register properties, units, reviews and their categories in the plugin, ready for ACF to come off"`

### Task 2: Register the fields and one way to read them

**Files:**
- Create: `includes/class-sl-esf-fields.php`
- Test: `tests/fields.spec.js`

**Interfaces:**
- Consumes: Task 1's types.
- Produces: `SL_ESF_Fields::MAP` (object kind => type slug => field name => kind, where kind is one of `text, textarea, richtext, url, number, image, gallery, one, many, select`); `sl_esf_field( string $name, int $object_id, string $object = 'post' ): mixed` returning `int` for image/one (0 when empty), `int[]` for gallery/many (order kept), `int|''` for number, `string` otherwise; `$object` is `post`, `term` or `user`.

- [ ] **Step 1: Write the failing tests**

`reads ACF's stored shapes`: the set-up writes meta exactly as ACF does (`image_gallery` = `serialize(['12','7','30'])`, `select_units` = `serialize(['5','6'])`, `unit_property` = `'9'`, `total_guests` = `'14'`, term `featured_image` = `'44'`, user `favourites` = `serialize(['9'])`) and prints `sl_esf_field()` results as JSON:

```js
expect(out.image_gallery).toEqual([12, 7, 30]);
expect(out.select_units).toEqual([5, 6]);
expect(out.unit_property).toBe(9);
expect(out.total_guests).toBe(14);
expect(out.term_featured_image).toBe(44);
expect(out.user_favourites).toEqual([9]);
expect(out.missing_gallery).toEqual([]);
```

`shows the fields to editors over REST`: `GET /wp-json/wp/v2/property/<id>?context=edit` as admin has `meta.tagline` and `meta.image_gallery`; the same request signed out has no `meta.booking_link` in edit context (refused).

- [ ] **Step 2: Run and see them fail**

Run: `npx playwright test tests/fields.spec.js --workers=1`
Expected: FAIL.

- [ ] **Step 3: Implement `SL_ESF_Fields` and `sl_esf_field()`**

Register every field in the list with `register_post_meta` / `register_term_meta` / `register_meta( 'user', ... )`, `single => true`, `show_in_rest => true` (array schema for gallery and many), `auth_callback` requiring the matching edit capability. Writes keep ACF's shapes (ID strings in a serialized array) so a later switch back to ACF would still read them.

- [ ] **Step 4: Run and see them pass**

Expected: PASS, 2 tests.

- [ ] **Step 5: Replace every ACF call**

Swap `get_field`/`get_field_object`/`update_field` for `sl_esf_field()` (and `update_post_meta` where the plugin writes) in: `sl-elementor-search-form.php` (~807, 830-831), `class-sl-esf-related-widget.php` (236-237, 279-286), `class-sl-esf-unit-property-backfill.php` (17), `class-sl-esf-favourites.php` (28, 64, 102-105), `class-sl-esf-amenities-widget.php` (321-341), `class-sl-esf-property-map.php` (368-380: read `google_map_link` by name instead of scanning ACF's fields).

- [ ] **Step 6: Prove nothing calls ACF any more**

Run: `grep -rnE "get_field|update_field|acf_" --include=*.php includes sl-elementor-search-form.php`
Expected: no output. Then `npm test`: every existing spec still passes.

- [ ] **Step 7: Commit**

`git commit -m "Read every Hiraste field without ACF, keeping ACF's stored shapes"`

### Task 3: Keep units and properties linked both ways

**Files:**
- Create: `includes/class-sl-esf-unit-link.php`
- Test: `tests/unit-link.spec.js`

**Interfaces:**
- Consumes: `sl_esf_field()`.
- Produces: nothing other tasks call; it listens to meta changes on `select_units` and `unit_property`.

- [ ] **Step 1: Write the failing tests**

Property P, units U1, U2, U3, second property Q.

```js
// set P.select_units = [U1, U2]
expect(field('unit_property', U1)).toBe(P);
expect(field('unit_property', U2)).toBe(P);
// set P.select_units = [U2]
expect(field('unit_property', U1)).toBe(0);       // dropped unit is unlinked
// set U3.unit_property = P
expect(field('select_units', P)).toEqual([U2, U3]); // added at the end
// set U3.unit_property = Q
expect(field('select_units', P)).toEqual([U2]);
expect(field('select_units', Q)).toEqual([U3]);
// set Q.select_units = [U2]  (U2 moves from P to Q)
expect(field('select_units', P)).toEqual([]);
```

- [ ] **Step 2: Run and see them fail**

- [ ] **Step 3: Implement**

Hook `added_post_meta`, `updated_post_meta` and `deleted_post_meta` for those two keys, with a static re-entry guard so its own writes do not trigger it again. A unit belongs to at most one property, as ACF's settings had it.

- [ ] **Step 4: Run and see them pass**

- [ ] **Step 5: Commit**

`git commit -m "Keep each unit and its property linked from both sides"`

### Task 4: Edit screens

**Files:**
- Copy: `blueworx-page-editor/` from the foundation (vendored).
- Create: `includes/class-sl-esf-editors.php`
- Test: `tests/editors.spec.js`

**Interfaces:**
- Consumes: `SL_ESF_Fields::MAP`, the page editor's `Editor::register( array $screen )` with a `read`/`write` callback store (see the foundation's `docs/superpowers/specs/2026-08-27-page-editor-standard-design.md`).
- Produces: editor screens `hiraste-property`, `hiraste-unit`, `hiraste-review`.

- [ ] **Step 1: Write the failing tests**

`property editor keeps everything`: open a property set up with every field filled, change only `tagline`, save. Every other meta value is byte-for-byte what it was (compare a REST dump before and after), `image_gallery` order unchanged.

`gallery reorder saves in order`: move the third picture first, save, `image_gallery` reads `[30, 12, 7]`.

`linking a unit from the property`: tick a unit in the property's Units list, save; the unit's `unit_property` is the property (Task 3).

`category fields`: on Collections' edit screen, change `short_description`, save; term meta updated, `featured_image` untouched.

`user fields`: on the profile screen, `contact_number` saves; `favourites` is not editable there (the visitor's own list).

- [ ] **Step 2: Run and see them fail**

- [ ] **Step 3: Implement**

Property tabs: General (title, tagline, location, pricing, short description, description, gallery, booking link), Plan your stay, Directions, Guest data, Team, Units and reviews (the two `*_has_*` selects and the two lists, as `scrolllist` of the matching type). Unit: General, Guest data. Review: Details. Read and write callbacks go through the existing meta keys and shapes, never the page editor's own keys. Galleries are a `repeater` of `media`. Category fields on WordPress's own add/edit term forms, user fields on the profile screen, styled with the admin design system.

- [ ] **Step 4: Run and see them pass**

- [ ] **Step 5: Commit**

`git commit -m "Edit properties, units and reviews on the shared editor, without ACF"`

### Task 5: Release and prove it on staging

- [ ] **Step 1:** Bump to 0.18.0 in the plugin header, `SL_ESF_VERSION` and `package.json`; add `changelog.d/acf-takeover.md` ("Properties, units, reviews and their details now come from the Hiraste plugin, so ACF PRO can be removed.").
- [ ] **Step 2:** Open the pull request; CI green.
- [ ] **Step 3 (staging, after merge and release):** Snapshot staging. Save a REST dump of every property, unit, review, category and user field.
- [ ] **Step 4:** Switch ACF PRO off on staging.
- [ ] **Step 5:** Dump again and compare. Expected: identical. Every address in the URL list answers 200. Open three properties, a unit and a review in the editor; every field shows.
- [ ] **Step 6:** Leave ACF off on staging for the rest of the build. If anything differs, switch ACF back on first, then find out why.

---

## What this plan does not cover yet

- The detailed tasks for Phases 2 and 3 (written when each starts).
- Hours per role on the Forge card (needed before it can move to In development).
