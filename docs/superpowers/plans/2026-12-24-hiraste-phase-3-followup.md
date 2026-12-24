# Hiraste Phase 3 follow-up: match live's listing pages and cards

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** The built-in listing pages and cards show what live shows today, so switching them on loses nothing.

**Architecture:** All in the plugin. The listing page template gains a picture header; the result card and the "People Also Like" card are redrawn to live's fields. Unit and review pages already redirect (commit 5ee8330).

**Tech Stack:** PHP, plain CSS/JS, Playwright against the local WordPress (`npm run wp:up`, then `npx playwright test <spec>`).

**Spec:** Luke, 24 Dec 2026: "redirect units and reviews, match live cards". Live's cards are described in the audit gaps doc (docs/superpowers/plans/2026-12-24-hiraste-elementor-audit-gaps.md, items 2 to 4) and the design review (scratchpad figma-review.md). Where design and live differ, live wins.

## Global Constraints

- Read every field with `sl_esf_field()`. Galleries and "many" lists are arrays of ID strings; numbers are strings.
- Colours and fonts come from the theme's named styles via CSS custom properties already used in assets/sl-esf-property-cards.css and assets/sl-esf-property-page.css. No `!important`.
- Text domain `blueworx-hiraste-enhancements`. Every user-facing string translatable.
- Keep `.sl-esf-card`, `.sl-esf-card__title`, `.sl-esf-card__favourite`, `.sl-esf-card__view`, `.sl-esf-card__map` class names: the favourites list, its tests and site CSS rely on them.
- An empty field draws nothing: no empty element, no stray separator.
- Never run two Playwright runs at once. The local site is slow: give pages 90 s.
- No version bump per task; the release task at the end does it.

## Review Focus

1. A property with no price, no location, no amenities and no map link still gives a tidy card (name, photo, View property, heart).
2. A property with more than 8 amenities shows exactly 8.
3. A term with no picture of its own falls back to the default picture; with neither, the header is the plain heading as today.
4. The phone layout: card stacks, heart sits on the photo.
5. The favourites list in the dashboard uses the same card and must still work (heart removes the card).

---

### Task 1: Picture header on listing and search pages

**Files:** Modify templates/property-results.php, includes/class-sl-esf-templates-settings.php, includes/class-sl-esf-property-templates.php, assets/sl-esf-property-cards.css (or the CSS the listing page already loads). Test: tests/property-templates.spec.js (add a describe block) or a new tests/listing-header.spec.js.

**Interfaces:** Produces `SL_ESF_Property_Templates::header_image_id(): int`.

- Live: a picture fills the header behind the white centred H1, with a 30% black overlay, at least 500px high on desktop. Term pages use the term's `featured_image` term field; `/properties/`, amenity pages without a picture and search results use the default picture (live uses attachment 618, home_background.png).
- `header_image_id()`: on a collections/destinations/amenities term page, the term's `featured_image` (`sl_esf_field( 'featured_image', $term_id, 'term' )`) when it is an attachment; else the option `sl_esf_listing_header_image` (absint, default 0) when that is an attachment; else 0.
- Settings > Property templates gains "Default header picture": a number field for the attachment ID with a small preview when set, saved to `sl_esf_listing_header_image` through the screen's existing save handler and nonce. Description: "Shown behind the heading on the properties list, search results, and any category with no picture of its own."
- Template: when the ID is non-zero, the header gets the modifier `sl-esf-page__header--picture` and an `<img>` from `wp_get_attachment_image( $id, 'full', false, [ 'class' => 'sl-esf-page__header-image', 'alt' => '', 'fetchpriority' => 'high' ] )` placed first inside the header, positioned behind the content with CSS. The H1, descriptions, search form and count stay in their current order. When 0, output is unchanged from today.
- Search results heading stays as now.
- [ ] Tests: term with picture shows that image in the header; term without picture plus option set shows the default; option unset and no term picture shows no header image and no modifier class; settings field saves and shows the preview; no PHP notices.
- [ ] Commit: "Show a picture behind the heading on listing and search pages, as live does"

### Task 2: Result card matches live

**Files:** Modify includes/class-sl-esf-property-templates.php (`render_card`), assets/sl-esf-property-cards.css. Tests: update tests that assert the old card's facts (grep `sl-esf-card__facts`, `Sleeps`, `bedrooms` in tests/), add cases in tests/property-templates.spec.js.

**Interfaces:** `render_card( int $property_id ): string` keeps its signature. Consumes `SL_ESF_Property_Sections::amenities()` if it can draw a limited, icon-and-name list; otherwise a private helper in render_card's class.

Live card, in this order (horizontal: photo left about 45% width, full card height, cover; details right; 1px border in the body colour, section-band background):
1. Photo, linking to the property. Heart (`[favourite_button]`) sits on the photo only on phones (top right, 12px in, 44px circle, light background); on wider screens it sits in the actions row.
2. Name, H3, linking to the property.
3. `pricing_overview` as a line (e.g. "GBP 683 per unit per week").
4. `location` field; when empty, the destination names joined with ", " (as today's place line).
5. Amenities: up to 8 of the property's `amenities` terms, in name order, each with its `featured_image` icon (50x50, alt "") and name, two columns.
6. A rule (80% width, 2px).
7. "View on map": map-pin icon plus underlined caps text, linking to `google_map_link` in a new tab with rel noopener; when that field is empty, today's computed directions link; when neither, nothing.
8. Actions row: "View property" button (theme primary button look) then the heart (wider screens).
- Drop the Sleeps/bedrooms facts line (live doesn't show it).
- Tablet and phone: stacked, photo on top, centred text; name in the heading font at 22px on phones.
- [ ] Tests: all eight parts present and in order for a full fixture; a property with 10 amenities shows 8; a bare property shows only photo placeholder, name, View property and heart with no empty elements; map link prefers `google_map_link`; at a 390px wide viewport the heart is inside the photo box; favourites tests still pass.
- [ ] Commit: "Result cards show price, location, amenities and the map link, as live does"

### Task 3: "People Also Like" card and carousel match live

**Files:** Modify includes/class-sl-esf-property-templates.php (`render_related` and a new `render_related_card`), CSS. Tests: tests/property-templates.spec.js and tests/property-page.spec.js where they assert related cards.

**Interfaces:** Produces `SL_ESF_Property_Templates::render_related_card( int $property_id ): string`. Consumes `SL_ESF_Property_Sections::carousel( array $slides, array $args )`.

- Card: photo (cover, about 700x375 ratio), with a white 80%-opacity panel overlapping its lower part holding: name (H3, secondary colour, centred, links to the property), `tagline`, a row of three icon-and-number facts from the property's own fields `total_units`, `total_guests`, `total_bedrooms` (each with an accessible label: "Units", "Guests", "Bedrooms"; a fact whose field is empty is left out), and a full-width "More info" button linking to the property. No price, map link or heart.
- On the property page (the built-in template and the automatic list) the related list is a carousel of up to 6 using the shared carousel helper, with arrows, no autoplay. The `[hiraste_related_properties]` shortcode and the related block keep their count/columns attributes but use the new card; their default count stays 3.
- [ ] Tests: card shows name, tagline, three facts with labels, More info; an empty fact is left out; property page shows at most 6 related cards in a carousel; no PHP notices.
- [ ] Commit: "People Also Like shows tagline, units, guests and bedrooms with More info, as live does"

### Task 4: Release

- Bump to 0.20.0 everywhere the version lives; add changelog.d/live-cards.md (Added: unit and review pages send visitors to their property; picture header; Changed: result and related cards match live). Update readme if it lists features.
- Run the full suite once; lint once.
- Build `../blueworx-client-hiraste-0.20.0.zip` with bsdtar, inner folder `blueworx_hiraste_enhancements/`, remove the 0.19.0 zip, list it.
