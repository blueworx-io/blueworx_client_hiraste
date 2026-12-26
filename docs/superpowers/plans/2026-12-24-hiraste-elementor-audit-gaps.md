# Hiraste: what the Elementor audit found that the plans don't cover yet

Audit of live hiraste.com on 24 Dec 2026, read only: 31 Elementor documents (17 templates, the kit, 13 pages), plus the UiCore header, blog, 404 page and menus. The full inventory is in the session scratchpad (elementor-audit.md). This list compares it with the master plan and the Phase 3 plan.

## Already covered

- Plugin (Phase 3):
  - search form on Home, Advanced Search and search results
  - search results and listing pages
  - property page
  - amenities, units and reviews
  - unit pop-up
  - destination and collection grids and carousels on Home, Collections and Destinations
  - property count
  - favourites
- Rebuild in blocks (Phase 4): the 10 Elementor pages that need it. Forge is not an Elementor page. Sample Page and the two old drafts are binned.
- Forms: there are no Elementor forms. Contact Us and List with us already use SureForms.
- Nothing uses Element Pack widgets, UiCore Animate, Elementor custom code or motion effects.

## Gaps in the plugin (add to Phase 3)

1. Unit and review pages (`/unit/<slug>/`, `/review/<slug>/`): today they show only a title and an empty body. Proposed: send each one to its property page, with units opening their details pop-up. Luke to confirm.
2. Picture at the top of listing and search pages. Live shows the category's picture, or a default home picture, behind the heading on `/properties/`, on collection and destination pages, and on search results. The built-in pages show only a heading.
3. Result card. Live shows price, location, up to 8 amenities, "View on map", "View property" and the heart. The built-in card shows place, sleeps, bedrooms, "View property", "View on map" and the heart, with no price and no amenities. Luke to decide: match live, or keep the simpler card.
4. "People Also Like" card. Live shows the tagline, units, guests and bedrooms, and "More info", as a carousel of 6. The plugin draws the same card as the results.

## Gaps in the theme (add to Phase 2)

5. Blog list. Live cards show a category label, title, excerpt, author and read time, 12 to a page. The plan has picture, category, title and date. Luke to decide on excerpt, author and read time.
6. 404 page: live says "Error 404 / We can't seem to find the page you're looking for. / Go back to homepage". Check that the theme has an equivalent.
7. Page title bar: UiCore prints the page's H1 on every normal page. Check that the theme prints page titles the same way on rebuilt pages.

## Gaps in the site build (add to Phase 4)

8. Fonts: the site uses Merriweather (headings), Nunito Sans (body and bold) and Square Peg (accent), not Inter/Sora as the master plan says.
   Colours: primary #E7A349, secondary/body #255A6B, accent #A4C7C4, headline/dark #1E2328, light #FAF5EB, section background #FAECDC.
9. Header (UiCore):
   - sticky, shrinks on scroll, transparent over the hero
   - mobile drawer menu
   - Register, Login and Search buttons, a desktop set and a mobile set
   Rebuild all of this in Spectra Pro, pointing Register and Login at the new pages.
10. Footer:
    - the "Destinations" and "Collections" picture cards that show only on About Us, Property Requirements and Social Responsibility; put them on those pages directly
    - the social icons (email, Facebook, Instagram, X, Pinterest), which have no links today: Luke to supply them
    - the copyright line, which links to uicore.co; drop that link
    - the five Contact menu items, which all go to /contact-us/: keep as they are, or link straight to each enquiry type
11. Sign-up form: match the current fields. First name, last name, username, email, password, and "I accept the Terms and Conditions".
12. Additional CSS (12 KB): much of it targets Elementor and SureDash and will be dead. Keep the advanced search form rules (the new block uses the same classes), check the blog rules, and move what stays into theme named styles.
13. The decorative connector lines (Elementor global 446) between sections on Home, About, Property Requirements, the footer and the archives: redraw them with a separator using an `hr-` class, or with the section blocks' own lines.
14. Home "why us?" three icon boxes and the quote picture: rebuild them in blocks.
15. About Us mentions a "Hide Property" feature in its search copy. Check whether that feature exists. If it doesn't, change the words.

## Not a gap, just noted

- `/amenities/` is a 404 today; leave it.
- Property Requirements (page 487) is really the "Hi!" story page.
- The page at /press-and-media/ is titled "Booking Enquiry".
- The Saved Items page is SureCart's saved products list, separate from property favourites.
