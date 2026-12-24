# Hiraste Phase 3: Replace the Elementor Features — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything Elementor, Elementor Pro and Element Pack Pro draw on hiraste.com today can be drawn by this plugin instead, so Phase 4 can rebuild the site on the Enhance theme and switch Elementor off.

**Architecture:** New server-drawn blocks (search form, amenities, units, reviews, category grid, favourites) and one plugin-drawn property page template, all reading data through `sl_esf_field()`. The property page joins the existing `sl_esf_builtin_templates` switch as a new `single` key, off by default, so live keeps its Elementor pages until Phase 4 switches it on. The Elementor code stays in this release and is removed in a later one, after go-live.

**Tech Stack:** WordPress plugin (PHP, plain JS/CSS, no build step), block.json server-rendered blocks registered the way `blocks/related-properties/` is, Playwright against the foundation's local WordPress (`npm run wp:up`, then `npm test`).

**Spec:** The master plan `docs/superpowers/plans/2026-12-23-hiraste-conversion.md` (Phase 3 scope, decisions, Global Constraints). What the site shows today: the Elementor inventory read from live on 24 Dec 2026 (summarised under "What the site shows today" below). What the plugin has today: the code map of 24 Dec 2026 (summarised under "Starting point").

## Global Constraints

- Every Global Constraint of the master plan applies (build order, no site JavaScript, `hr-` site CSS, every old address keeps working, data stays where ACF put it, plugin folder `blueworx_hiraste_enhancements`, zip `blueworx-client-hiraste-<version>.zip` built with bsdtar one level above the repo, version bump plus `changelog.d/` fragment per pull request).
- No new code may need Elementor, Elementor Pro, Element Pack Pro, UiCore or ACF to be active. Every field read goes through `sl_esf_field()`.
- Nothing visible on live changes when this release is installed: every new template is behind a switch that is off by default, and every new block is only drawn where a page uses it.
- The Enhance theme is a classic PHP theme: the property page template uses `get_header()` / `get_footer()` and must not open a second `<main>` (the theme's `header.php` already opens `<main id="content" class="blueworx-main">`).
- Images are drawn with `wp_get_attachment_image()` so the Cloudinary plugin keeps serving them.
- Rich text fields (`wysiwyg` in `SL_ESF_Fields::MAP`) are drawn the way ACF drew them: `wptexturize`, `convert_smilies`, `wpautop`, `shortcode_unautop`, `do_shortcode`, and `$GLOBALS['wp_embed']->autoembed`. Plain text and textarea fields are escaped with `esc_html()` (textarea through `nl2br`).
- Blocks: `apiVersion` 3, `category` `widgets`, `editorScript` `sl-esf-blocks-editor`, `render` `file:./render.php`, `supports.html` false, `supports.customClassName` false, text domain `blueworx-hiraste-enhancements`.
- Copy is plain British English. Card and section words match the live site (listed below) unless this plan says otherwise.
- The script and style handle `sl-esf-frontend` (assets/sl-esf.js, assets/sl-esf.css) is registered by the plugin on `init`, not only on Elementor's hook, so the blocks work with Elementor off.

## Review Focus

1. A property with no units, no reviews, no gallery or an empty field must show no empty heading or empty section. Pinned in Task 5.
2. A signed-out visitor pressing Favourite is sent to sign in and comes back to the same page, not shown an alert. Pinned in Task 8.
3. The unit details dialog opens from the keyboard, closes with Escape and the close button, returns focus to the card, and `?unit_id=<id>` in the address opens it on load. Pinned in Task 4.
4. Pages are cached for signed-out visitors: the unit dialog and the search suggestions must work from a cached page with no nonce. Pinned in Tasks 1 and 4.
5. Two carousels of the same block on one page (Home has two) scroll on their own. Pinned in Task 6.

---

## What the site shows today (live, 24 Dec 2026)

- **Property page** (Elementor template 1027), top to bottom: title; `pricing_overview` ("From GBP 1033 per unit per week"); `location`; Units / Sleeps / Bedrooms from `total_units`, `total_guests`, `total_bedrooms`; "book now" button to `booking_link`; "VIEW ON MAP" link to `google_map_link`; favourite heart; the first 6 amenities with a "see more" link to the full list; the gallery (`image_gallery`, about 30 pictures); intro (`short_description`, `description`); "Plan Your Stay" (`stay_details`, then "Rooms" `room_image` + `room_description`, "Activities" `activity_image` + `activity_description`, "Location" `location_image` + `location_description`); "Amenities" (all, icon and name); "Units" (unit cards, open the unit pop-up); "Sustainability Statement" (fixed placeholder text, no field); "Meet The Team" (`team_image`, `team_description`); "What Guests Say" with heading "We Keep Coming Back, So It Must Be Good!" (review cards); "Location & getting here" (map, "Get directions", `road_details`, `rail_description`, `air_details`); "People Also Like" (related properties).
- **Unit card** (1265): featured image, title, Sleeps `total_guests`, Bedrooms `total_bedrooms`, Bathrooms `total_bathrooms`; image and title open the pop-up.
- **Unit pop-up** (1374 + 1353): title; Sleeps, Bedrooms, Bathrooms; "Amenities" (names of the unit's `amenities` terms); `unit_gallery` in 2 columns; "description" (`unit_description`); "close" button. Width 1280px, height 90vh.
- **Review card** (1120): `review_copy` (bold, centred), then the review title (the reviewer's name).
- **Amenity** (1066): the term's `featured_image` at 50px, then the term name.
- **Category card** (830, Home): term `featured_image` (300px high, cover), name, `short_description`, "find out more" button to the term page.
- **Home**: search form; "Destinations" carousel (up to 20 destinations, autoplay 3s); "collections" grid (5 shown, "Load More"); "trending now" carousel (3 destinations, autoplay 2s).
- **Search results** (4109): "Search Results" heading, search form, property count (`[tax_post_count]`), results.
- **Category pages** (752, e.g. `/collection/<slug>/`): term `short_description`, `secondary_description`, property count, results.
- **Advanced Search page** (617): the search form.
- **SureDash "Favourites"** (portal 4056): only lists the 9 newest properties, not the visitor's saved ones. The plugin's heart saves to user meta `favourites`.

## Starting point (this repo, 24 Dec 2026)

- Already built without Elementor: search results and listing templates and the related properties list (`SL_ESF_Property_Templates`, option `sl_esf_builtin_templates` keys `search`, `archive`, `related`, settings screen `class-sl-esf-templates-settings.php`), blocks `hiraste/property-results` and `hiraste/related-properties`, the map (`SL_ESF_Property_Map::render( int $id, bool $collapsible )`), the favourite button (`[favourite_button post_id]`), the property count (`[tax_post_count]`), the simple search box.
- Card drawer to reuse: `SL_ESF_Property_Templates::render_card( int $property_id ): string`.
- Carousel to reuse: `[data-sl-esf-carousel]` markup and JS in `assets/sl-esf.js` / `assets/sl-esf.css` (see `class-sl-esf-related-widget.php` for the markup).
- Search form markup to reuse: `SL_ESF_Widget::render()` in `includes/class-sl-esf-widget.php:72-226`.
- No property page template exists; a property falls to the theme's `single.php`.

## File structure

- Create `includes/class-sl-esf-search-form.php`: draws the advanced search form from plain settings; used by the Elementor widget and the new block.
- Create `includes/class-sl-esf-property-sections.php`: draws amenities, units, reviews and the unit details, one static method each; used by blocks, the dialog and the property page.
- Create `includes/class-sl-esf-unit-dialog.php`: the dialog, its public REST route and assets.
- Create `includes/class-sl-esf-term-grid.php`: draws a grid or carousel of category cards.
- Create `templates/property-single.php` and `assets/sl-esf-property-page.css`.
- Create `assets/sl-esf-unit-dialog.js`, `assets/sl-esf-term-grid.js` (only if the shared carousel JS cannot cover autoplay and load more).
- Create blocks `blocks/search-form/`, `blocks/property-amenities/`, `blocks/property-units/`, `blocks/property-reviews/`, `blocks/term-grid/`, `blocks/favourites/` (each `block.json` + `render.php`), and add them to `SL_ESF_Property_Templates::BLOCKS` or the equivalent registration list.
- Modify `sl-elementor-search-form.php` (load files, register `sl-esf-frontend` on `init`), `includes/class-sl-esf-widget.php` (call the shared form), `includes/class-sl-esf-property-templates.php` (new `single` switch, page additions), `includes/class-sl-esf-templates-settings.php` (new checkbox, wording without Elementor), `templates/property-results.php`, `includes/class-sl-esf-favourites.php`, `assets/sl-esf-favourites.js`, `blocks/editor.js` (editor previews for new blocks, following the existing ones).
- Tests: `tests/search-form.spec.js`, `tests/property-sections.spec.js`, `tests/unit-dialog.spec.js`, `tests/property-page.spec.js`, `tests/term-grid.spec.js`, `tests/favourites.spec.js`, plus additions to `tests/property-templates.spec.js`. Each sets up its own fixture mu-plugin the way `tests/property-templates.spec.js` does.

---

### Task 1: Search form block

**Files:**
- Create: `includes/class-sl-esf-search-form.php`, `blocks/search-form/block.json`, `blocks/search-form/render.php`
- Modify: `includes/class-sl-esf-widget.php`, `sl-elementor-search-form.php`, `assets/sl-esf.js` (drop the `e_search_props` copy at :168-179), `blocks/editor.js`
- Test: `tests/search-form.spec.js`

**Interfaces:**
- Produces: `SL_ESF_Search_Form::render( array $settings ): string`, keys and defaults exactly the widget's: `placeholder_destination` "Where would you like to go?", `search_button_label` "SEARCH", `max_units` 10 (1-20), `default_units` 0 (0-10), `default_guests` 0 (0-50), `advanced_label` "Advanced Search", `form_action` "/". Block `hiraste/search-form` with camelCase attributes `placeholder`, `buttonLabel`, `maxUnits`, `defaultUnits`, `defaultGuests`, `advancedLabel`, `action` mapped onto those keys. `sl-esf-frontend` registered on `init`.

- [ ] **Step 1: Write the failing tests**

`search form block draws the same form as the widget`: a fixture page holding `<!-- wp:hiraste/search-form /-->` has `form.sl-esf__form[method=get]`, `input[name=s]`, `input[name=post_type][value=property]`, `select[name=guests]`, `select[name=units]` with 10 options after the empty one, `input[name=unit_boxes]`, and checkbox groups `destinations[]`, `collections[]`, `amenities[]` listing the fixture terms.
`search form block works without Elementor`: the page loads `sl-esf.js`; typing two letters of a fixture destination into the Where box shows the suggestion list; pressing "+ Add unit" adds a unit row; submitting goes to `/?s=…&post_type=property…`.
`suggestions work for a signed-out visitor`: the suggest request answers 200 with no cookie and no nonce.
`block attributes change the form`: `maxUnits` 4 gives 4 unit options; `buttonLabel` "Find" shows "Find".

- [ ] **Step 2: Run them to see them fail** — `npx playwright test tests/search-form.spec.js`, expected FAIL (block not registered).

- [ ] **Step 3: Move the widget's markup into `SL_ESF_Search_Form::render()`**, make `SL_ESF_Widget::render()` call it with its settings, add the block, register `sl-esf-frontend` on `init` and enqueue it from the block's render.

- [ ] **Step 4: Run the new spec and `tests/performance.spec.js` (search form labels) and `tests/front-end.spec.js`** — all PASS.

- [ ] **Step 5: Commit** — "Add a search form block that works without Elementor".

### Task 2: Amenities block

**Files:**
- Create: `includes/class-sl-esf-property-sections.php`, `blocks/property-amenities/block.json`, `blocks/property-amenities/render.php`
- Modify: `blocks/editor.js`, `assets/sl-esf.css` (new `.sl-esf-amenities` rules; leave the Elementor rules at :208-228 alone)
- Test: `tests/property-sections.spec.js`

**Interfaces:**
- Produces: `SL_ESF_Property_Sections::amenities( int $post_id, array $args ): string` with `limit` (0 = all, default 0), `columns` (1-6, default 3), `more_link` (string anchor, default ''), `more_label` (default "see more"). Sorted by name, case-blind, as the widget did. Each item: `wp_get_attachment_image()` of the term's `featured_image` at 50px with empty alt, then the name. When `limit` hides some and `more_link` is set, a link with `more_label` follows. Empty string when the post has no amenities. Block `hiraste/property-amenities` with `limit`, `columns`, `moreLink`, `moreLabel`; post is the current post.

- [ ] **Step 1: Write the failing tests** — `amenities lists every term by name with its picture`, `limit shows the first N and a see more link to the anchor`, `a property with no amenities draws nothing` (no wrapper element), `an amenity with no picture still shows its name`.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement the method and the block.**
- [ ] **Step 4: Run the spec** — PASS.
- [ ] **Step 5: Commit** — "Add an amenities block".

### Task 3: Units and reviews blocks

**Files:**
- Modify: `includes/class-sl-esf-property-sections.php`, `blocks/editor.js`, `assets/sl-esf.css`
- Create: `blocks/property-units/`, `blocks/property-reviews/` (block.json + render.php each)
- Test: `tests/property-sections.spec.js`

**Interfaces:**
- Consumes: `select_units`, `select_reviews`, `property_has_units`, `property_has_reviews` through `sl_esf_field()`.
- Produces: `SL_ESF_Property_Sections::units( int $property_id, array $args ): string` and `::reviews( int $property_id, array $args ): string`, args `layout` (`grid`|`carousel`, default `grid`), `columns` (1-4, default 3). Posts in the stored order, published only. Nothing drawn when the list is empty or the `*_has_*` value is `no` (any case).
  - Unit card: `article.sl-esf-unit-card` with featured image, title, "Sleeps N", "N Bedrooms", "N Bathrooms" (a fact with no value is left out), and the image and title inside one `button.sl-esf-unit-card__open[data-sl-esf-unit="<id>"]` so the card opens the dialog (Task 4).
  - Review card: `article.sl-esf-review-card` with `review_copy` (escaped, line breaks kept) and the review title.
  - Carousel uses the existing `[data-sl-esf-carousel]` markup, with plain inline SVG arrows in place of the `eicon-*` spans and no `elementor-swiper-button` class.
- Blocks `hiraste/property-units` and `hiraste/property-reviews` with `layout`, `columns`.

- [ ] **Step 1: Write the failing tests** — `units appear in the order they were linked`, `a draft unit is left out`, `unit card shows sleeps, bedrooms and bathrooms`, `review card shows the words and the name`, `has_units set to No hides the units`, `carousel layout scrolls with the arrows and needs no Elementor`, `a review with HTML in its words shows it as text`.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement both methods and blocks.**
- [ ] **Step 4: Run the spec** — PASS.
- [ ] **Step 5: Commit** — "Add units and reviews blocks, grid or carousel".

### Task 4: Unit details dialog

**Files:**
- Create: `includes/class-sl-esf-unit-dialog.php`, `assets/sl-esf-unit-dialog.js`
- Modify: `includes/class-sl-esf-property-sections.php`, `sl-elementor-search-form.php`, `assets/sl-esf.css`
- Test: `tests/unit-dialog.spec.js` (new; leave `tests/unit-popup.spec.js` and the Elementor pop-up code untouched)

**Interfaces:**
- Consumes: the `button[data-sl-esf-unit]` from Task 3.
- Produces: `SL_ESF_Property_Sections::unit_details( int $unit_id ): string` (title as `h2`; Sleeps, Bedrooms, Bathrooms; "Amenities" with the unit's amenity names; `unit_gallery` pictures in two columns; "Description" with `unit_description` as rich text). REST route `GET /wp-json/sl-esf/v1/unit/<id>` returning `{ "html": "…" }`, public, published units only (404 otherwise), no nonce. One `<dialog class="sl-esf-unit-dialog">` printed in the footer only on pages that drew a unit card, with a "Close" button. Script handle `sl-esf-unit-dialog`.
- Behaviour: pressing a unit card opens the dialog, fetches the details, shows "Loading…" until they arrive and "Sorry, this unit could not be loaded." on failure; writes `?unit_id=<id>` with `history.replaceState` and removes it on close; a page loaded with `?unit_id=<id>` of a unit on that page opens it; Escape, the close button and a click on the backdrop close it; focus returns to the card. Dialog is at most 1280px wide and 90vh high, scrolls inside, and the page behind does not scroll.

- [ ] **Step 1: Write the failing tests** — `pressing a unit card opens its details`, `keyboard: Enter opens, Escape closes, focus returns to the card`, `the address carries unit_id while open and loses it on close`, `loading a page with unit_id opens that unit`, `a draft or unknown unit id answers 404`, `the details route works with no cookie and no nonce`, `the dialog is only printed on pages with unit cards`, `unit description HTML from an editor shows as formatted text`.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement the route, method, dialog and script.**
- [ ] **Step 4: Run `tests/unit-dialog.spec.js` and `tests/unit-popup.spec.js`** — both PASS.
- [ ] **Step 5: Commit** — "Show unit details in a dialog drawn by the plugin".

### Task 5: Property page template

**Files:**
- Create: `templates/property-single.php`, `assets/sl-esf-property-page.css`
- Modify: `includes/class-sl-esf-property-templates.php` (`SWITCHES` gains `single`; `request_kind()` returns `single` for a singular property; `template_include` serves the new template when `single` is on), `includes/class-sl-esf-templates-settings.php` (checkbox "Property pages"), `includes/class-sl-esf-performance.php` (preload the first gallery picture on a built-in property page, alongside the hero preload)
- Test: `tests/property-page.spec.js`

**Interfaces:**
- Consumes: Tasks 2-4, `SL_ESF_Property_Map::render()`, `[favourite_button]`, `SL_ESF_Property_Templates::render_related()`.
- Produces: `SL_ESF_Property_Templates::is_on( 'single' )`. Template sections in this order, each its own `section` with an `id` and skipped whole when it has nothing to show:
  1. `#overview`: `h1` title; `pricing_overview`; `location`; facts Units / Sleeps / Bedrooms from `total_units`, `total_guests`, `total_bedrooms`; "Book now" link to `booking_link` (`rel="noopener"`, new tab); "View on map" link to `google_map_link`; favourite button; amenities with `limit` 6 and `more_link` `#amenities`.
  2. `#gallery`: `image_gallery` in stored order, featured image first if the gallery is empty, as a scrolling strip using the shared carousel; first picture loads eagerly, the rest lazily.
  3. `#about`: `short_description`, `description`.
  4. `#plan-your-stay`: heading "Plan Your Stay", `stay_details`, then "Rooms", "Activities", "Location" each with its image and description.
  5. `#amenities`: heading "Amenities", all amenities.
  6. `#units`: heading "Units", units block in grid.
  7. `#team`: heading "Meet The Team", `team_image`, `team_description`.
  8. `#reviews`: heading "What Guests Say", subheading "We Keep Coming Back, So It Must Be Good!", reviews in carousel.
  9. `#getting-here`: heading "Location & getting here", the map, "By road" `road_details`, "By rail" `rail_description`, "By air" `air_details`.
  10. `#related`: related properties with heading "People Also Like".
- The Sustainability Statement is left out: it is the same placeholder text on every property and has no field (ruling, see ledger).
- With the `related` switch also on, related properties are drawn once, not twice.

- [ ] **Step 1: Write the failing tests** — `switch off: a property page is drawn by the theme as before`, `switch on: every section shows for a property with every field filled, in the order above`, `a property with only a title shows the title and nothing empty` (no `h2` without content after it), `the old address /property/<slug>/ answers 200`, `rich text fields keep their paragraphs and shortcodes run`, `booking link opens in a new tab`, `related properties are drawn once`, `the page has one main element`, `no PHP warnings`, `at 390px wide nothing is wider than the screen`.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement the switch, template, styles and preload.** Styles use the variables in `blocks/tokens.css`, no typed-in colours.
- [ ] **Step 4: Run `tests/property-page.spec.js` and `tests/property-templates.spec.js`** — PASS.
- [ ] **Step 5: Commit** — "Draw property pages from the plugin, behind a switch".

### Task 6: Category grid and carousel block

**Files:**
- Create: `includes/class-sl-esf-term-grid.php`, `blocks/term-grid/`, and `assets/sl-esf-term-grid.js` only if needed
- Modify: `blocks/editor.js`, `assets/sl-esf.css`
- Test: `tests/term-grid.spec.js`

**Interfaces:**
- Produces: `SL_ESF_Term_Grid::render( array $args ): string`, args `taxonomy` (`destinations`|`collections`, default `destinations`), `layout` (`grid`|`carousel`, default `grid`), `count` (1-50, default 20; in a grid, the number shown before "Load More"), `columns` (1-5, default 3), `autoplay` (seconds, 0 = off, default 0; carousel only, stops while hovered or focused and when the visitor prefers reduced motion), `show_description` (bool, default true), `button_label` (default "find out more"). Terms in the site's saved order (`sl_esf_term_order`), empty terms hidden. Card: `featured_image` 300px high, cover; name linked to the term page; `short_description`; button to the term page. "Load More" shows the rest of the grid (all are in the page; no request). Block `hiraste/term-grid` with camelCase attributes.

- [ ] **Step 1: Write the failing tests** — `destinations grid shows each destination that has properties`, `an empty collection is hidden`, `grid of 5 shows Load More, which shows the rest`, `two carousels on one page scroll on their own`, `autoplay moves the carousel and stops on hover`, `reduced motion stops autoplay`, `cards follow the saved order`.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the spec** — PASS.
- [ ] **Step 5: Commit** — "Add a category grid and carousel block".

### Task 7: Finish the search results and category pages

**Files:**
- Modify: `templates/property-results.php`, `includes/class-sl-esf-property-templates.php`, `includes/class-sl-esf-property-count.php` (drop the borrowed Elementor heading classes, keep `archive_count_h3`), `includes/class-sl-esf-templates-settings.php` (wording without Elementor)
- Test: `tests/property-templates.spec.js`

**Interfaces:**
- Consumes: `SL_ESF_Search_Form::render()` (Task 1), `[tax_post_count]`.
- Produces: the built-in search results page draws, under its title, the search form (defaults) and the property count, then the results. The built-in category page draws, under the term name, `short_description`, `secondary_description` and the property count, then the results. On a classic theme the template opens no second `<main>`.

- [ ] **Step 1: Write the failing tests** — `search results page shows the search form, filled with the search`, `search results page shows the property count`, `category page shows both descriptions and the count`, `a category with no descriptions shows no empty paragraphs`, `classic theme: one main element`, `settings screen no longer mentions Elementor`.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `tests/property-templates.spec.js`** — PASS.
- [ ] **Step 5: Commit** — "Show the search form, counts and descriptions on the built-in pages".

### Task 8: Favourites

**Files:**
- Modify: `includes/class-sl-esf-favourites.php`, `assets/sl-esf-favourites.js`, `assets/sl-esf-favourites.css`
- Create: `blocks/favourites/`
- Test: `tests/favourites.spec.js`

**Interfaces:**
- Consumes: user meta `favourites` through `sl_esf_field( 'favourites', $user_id, 'user' )`, `SL_ESF_Property_Templates::render_card()`, the theme's `blueworx_store_views` filter (entry keys `key`, `label`, `title`, `lede`, `icon`, `where`, `blocks`, `shortcode`).
- Produces:
  - Signed-out click: the browser goes to `wp_login_url( <current page> )` (so the theme's sign-in page, if it filters `login_url`, is used). No `alert()`.
  - `SL_ESF_Favourites::render_list(): string`, shortcode `[hiraste_favourites]` and block `hiraste/favourites`: the signed-in visitor's saved properties as cards in saved order, newest saved first; unpublished ones skipped; empty state "Nothing saved yet. Press the heart on any property to save it." with a link "Find a property" to `/properties/`; signed out: "Sign in to see your saved properties." with a sign-in link. Pressing a card's heart removes it from the list without a reload.
  - When `blueworx_store_views` exists, a view `key` `favourites`, `label` "Favourites", `title` "Your favourites", `lede` "The properties you have saved.", `icon` `heart`, `where` `both`, `shortcode` `hiraste_favourites`, placed straight after `dashboard`.

- [ ] **Step 1: Write the failing tests** — `signed out: pressing the heart goes to sign in and back`, `signed in: pressing the heart saves and the list shows it`, `pressing it again removes it from the list`, `a property later unpublished is left out`, `empty list shows the empty message and link`, `the dashboard shows a Favourites tab when the theme offers views` (fixture defines `blueworx_store_views` stand-in, checks the filtered entry), `existing saved lists in ACF's shape still read`.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the spec** — PASS.
- [ ] **Step 5: Commit** — "Send signed-out visitors to sign in, and list saved properties in the dashboard".

### Task 9: Release

**Files:** `sl-elementor-search-form.php` (header and `SL_ESF_VERSION` 0.19.0; Description no longer says Elementor), `package.json`, `package-lock.json` (top two version fields), `readme.txt` (Stable tag and `= 0.19.0 =` entry), `changelog.d/elementor-replacement.md` (`### Added`).

- [ ] **Step 1: Bump to 0.19.0 and write the changelog** in the user's words: new blocks for search, amenities, units, reviews, categories and favourites; property pages drawn by the plugin when switched on; unit details in a dialog; signed-out favourites go to sign in.
- [ ] **Step 2: Run the full suite once** — `npm test`, all PASS. Then `npm run lint` once and report what it finds.
- [ ] **Step 3: Commit** — "Version 0.19.0: blocks and a property page that replace Elementor".
- [ ] **Step 4: Build the zip** `../blueworx-client-hiraste-0.19.0.zip` with bsdtar from a clean export, excludes from the foundation's `scripts/plugin-zip-excludes.txt`; remove the 0.18.0 zip; list it and check every entry starts `blueworx_hiraste_enhancements/` with forward slashes.

---

## What this plan does not cover

- Removing the Elementor-only code (widgets, divider swap, loop-grid hiding, template helpers, the Elementor pop-up): a later release, after go-live.
- The header, footer, page rebuilds and switching the new templates on: Phase 4 site work.
- The header search icon doubling the simple search box: Phase 4 sets `sl_esf_show_site_search` off if needed.
