# Notes on the rebuild

What changed from live on each page and why, what was not done, and every placeholder to fill in.

Nothing here has been loaded onto any site. Each file was checked to read as clean blocks (no leftover HTML, no unknown shortcodes); none has been opened in the block editor yet, so the editor may still flag some blocks (most likely the menu links, social icons and SureForms blocks).

## Placeholders to fill in

- Footer social icons: email goes to hello@hiraste.com. Facebook, Instagram, X and Pinterest link nowhere on the live site, so they have no address yet. Each is named "FILL IN: ... link" in the editor. An icon with no address does not show to visitors, so the footer shows no icons until they are filled in.
- Sign-up page: the SureForms form ID. Build the registration form first (fields are listed at the top of signup.html), then put its ID in the form block.
- Picture descriptions (alt text): live's were file names, so every content image is left with an empty description. Add real ones for pictures that carry meaning (About Us photos, Home quote, sign-offs).
- Fonts: none to fill. The plugin (0.20.1 on) adds Merriweather, Nunito Sans and Square Peg; pick Merriweather for headings and Nunito Sans for body on the Design screen (see design.md).
- Copyright year in the footer is typed in as 2026.

## Header (header.html)

- Each page that opens with a photo has the class hr-over-photo on the block straight after the photo. It tells the header to start see-through. Keep that class if the page is edited.

- Same parts as live: menu drawer on the left, logo in the middle, Register, Login and Search on the right. On tablets and phones Register and Login move into the drawer, as live.
- Sticky, see-through over photo headers, solid and smaller on scroll: all from site.css, no script. Browsers that can't tie styles to scrolling get a plain solid sticky header.
- Register goes straight to the new sign-up page, so the sign-up page must be published before this header goes live (runbook step 9). Login goes to /customer-dashboard/, which shows the theme's sign-in screen to signed-out visitors. The theme's own "Sign in / My account" block could replace the Login button later if it should change once signed in.
- Live's header had a hidden HTML block with its own CSS and script. That is gone.
- The search icon is a picture, so it is turned white over photos with a filter. Check it looks right.
- The property page has no photo header, so the header is solid there.

## Footer (footer.html)

- Same layout as live: logo, rule and advanced search button; social icons; Menu; Contact Us; then copyright and legal links.
- Copyright no longer links to UiCore.
- The Contact Us column links all go to /contact-us/, as on live. Data/Privacy Enquiry, General Feedback, List with us, Press and media and Property Requirements each have their own page; say if the links should point to those instead.
- The orange connector line above the footer is now a block at the top of the footer, not page CSS.

## Pages

### Home (750)
- Hero, search bar over the photo, destinations carousel, quote, collections, why us, trending now: same order and wording as live.
- "Searching Made Simple" card: "Save what you love, hide what you don’t, and find the perfect property faster." becomes "Save what you love and find the perfect property faster." (Hide Property is coming off.)
- Collections uses the term grid with the three-then-two layout done in site.css.
- Destinations and collections follow the saved term order, not live's loop order. Check the order is right.
- Live's hero is 700px tall with a fixed background; the plugin's hero is its own fixed height and scrolls normally.

### Advanced Search (617)
- Same hero and heading as live, then the search form.

### Collections (576) and Destinations (502)
- Hero, intro text and the grid, as live. Picture and name only on each card (live has no button).

### About Us (637)
- All sections kept in order with live wording, built from standard blocks.
- "Use our Hide Property feature — instantly remove a listing from your results. It stays tucked away unless you choose to bring it back, so your shortlist remains clean, organised, and stress-free." becomes "Save the places you love to your favourites, so your shortlist remains clean, organised, and stress-free." The lead-in question above it stays.
- Destinations and Collections picture cards added at the end (on live they came from a footer section shown on certain pages).
- Some first headings changed level so each section starts with a level 2 heading. Looks the same.

### Contact Us (358)
- Hero, then the box with "How can we help?", the two paragraphs and the Booking Enquiry form (SureForms 738).

### Press and media (717), General Feedback (713), Data/Privacy enquiry (711)
- Orange title band with the page title (these pages had no photo on live), then the box with live wording.
- Data/Privacy says "via this form" but live has no form on the page. Either add the Booking Enquiry form or change the wording: your call.

### Property Requirements (487)
- Hero, "Hi!" intro, photo, six mint story cards, sign-off, List With Us box, explore cards. Wording as live; empty spacer paragraphs dropped.

### Sign up (new, replaces SureDash's Portal Register 4053)
- Heading "Join The Community", the SureForms registration form, and a Login link. Form fields and settings are listed at the top of signup.html.

## Pages not rebuilt

- Forge (4384): only the Forge shortcode. Nothing to rebuild.
- List with us (4485): already plugin section blocks. No change.
- Social Responsibility (4483): already plugin section blocks. Add the explore cards pattern at the end, because on live they came from the footer.
- Saved Items (4471): SureCart saved-items block only, no heading of its own (UiCore drew it). Favourites replaces it; retire it, or add an H1 if it stays.
- Shop (100): SureCart product list, no heading of its own. Needs an H1 at the top.
- Checkout (97), Customer Dashboard (98), Thank you (4391): SureCart pages on theme templates that print their own headings. No change.
- Blog (318): posts page, drawn by the theme. Live's blog post styling (orange bullets, underlined links, orange bar above headings) is not in site.css any more, because blog posts have no hr- class to hang it on. Options: move those rules into the plugin's stylesheet, or wrap each post in a group with an hr- class. Your call.
- Terms & Conditions (4394) and Privacy Policy (3): both start with a tall spacer that made room for UiCore's see-through header. Remove it and switch both to the Legal template, which prints the title. Privacy also has a "Cookie Policy" H1 partway down; make that a level 2 heading or the page will have two H1s.
- Portal Login (4052) and Portal Register (4053): SureDash blocks. Replaced by the theme sign-in and the new sign-up page, with redirects.
- Sample Page (2) and drafts 715 and 373: bin at go-live.

## Not done

- Figma-only extras not on live: the "Discover" section, hero arrows and coordinates, FAQ link, Social Responsibility in the menu.
- Pictures of words (Home quote, About and Property Requirements sign-offs) stay as pictures, as live.
- Exact pale orange band colour (see design.md).
- Letter spacing on buttons and labels (no named style for it).
- The orange connector line on live overlapped the bottom of each photo header; here it sits below the photo.

## Things to check on staging

- Header sticks to the top and stays above everything, including the admin bar when signed in.
- SureForms taller fields: SureForms' own styles may win; check field heights on Contact Us and Sign up. The taller-field rule now only reaches forms inside an hr-form group; the List With Us form styles itself.
- Search bar over the photo on Home and Advanced Search lines up, and the search form looks like live.
- Footer icons orange once addresses are added.

## Review points left open

- Footer social icons have empty addresses: placeholders until Hirasté sends the links.
- Data/Privacy says "via this form" with no form on the page: needs your decision.
- Press and media and General Feedback have a "Booking Enquiry" heading and an "On the other hand" line with no form, as live. Reads oddly; say if it should change.
- Sign-up form ID is 0 until the form is built; the runbook keeps the page as a draft until then.
- Pictures of words (Home quote, sign-offs) have no description yet.
- Breakpoints in site.css are typed in, because CSS can't read named styles in a media query.
- Searching Made Simple and Hide Property wording differ from live on purpose (above).
