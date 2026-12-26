# Loading the rebuild onto staging

Staging only. Do the steps in order; each ends with a check, and don't move on until it passes. Each step also says what visitors see and how to undo just that step.

The idea: everything new goes in while Elementor and UiCore are still on, so visitors keep seeing the old site. Only step 9 switches over.

## 1. Snapshot

Take a full staging backup (files and database) and note its name. Do not use Tools > Export: it hangs on this staging site. Each page keeps its own revisions, which are the per-page undo below.
Visitors see: no change.
Check: the backup shows in the host's backup list with today's time.
Undo for the whole job: restore this backup.

## 2. Install the plugin and theme

Upload and replace with these two zips:

- Plugin: blueworx-client-hiraste-0.21.0.zip (Plugins > Add New > Upload, replace current).
- Theme: the Enhance release that includes branch feature/blog-meta (blog card category, author, read time and post summary). Not released yet: staging runs a preview build of it. Install only; do not activate yet.

Also confirm SureForms Pro is active: the sign-up form needs its User Registration action.
Visitors see: no change (the theme is not active yet).
Check: Plugins shows Hirasté 0.21.0; Themes shows the Enhance release that includes the blog card category, author and read time.
Undo: upload the previous plugin zip.

## 3. Design screen

Set BlueWorx > Design as listed in design.md (Merriweather headings, Nunito Sans body and labels). The plugin (0.20.1 on) carries the three Hiraste fonts, so they appear in the list.
The Design screen only appears once the Enhance theme is active, so do this step straight after step 9. Also set the logo to media 4212 and the dark-background logo to 4214.
Visitors see: no change.
Check: the fonts list has Merriweather, Nunito Sans and Square Peg, and the reference page shows teal, orange, mint, near-black and cream with square corners.
Undo: put back the previous values (note them before changing).

## 4. Sign-up form and page

In SureForms, make the registration form listed at the top of signup.html. Note its ID. Add a Registration block first: the fields go inside it (it brings First Name, Last Name, Username, Email and Password). The Terms checkbox goes after it, because it cannot go inside. Then set the User Registration action: create a user, SureCart Customer role, sign them in, no email to them, and send them to the Dashboard page after.
Then make a page "Sign up", slug sign-up, paste signup.html (leave out the top comment) in the code editor, replace form ID 0 with the new ID, and save as a draft. Do not publish while the ID is still 0.
Visitors see: no change (form unused, page is a draft).
Check: the form preview shows all six fields and the Terms link opens the terms page; the draft page shows the form in the editor.
Undo: bin the draft page and the form.

## 5. New header, not live yet

In Spectra Pro > Headers, add a new header "Hirasté header (new)". Paste header.html (leave out the top comment) in the code editor and save it, but do not make it the default and give it no display rule yet. The current header 4623 stays live.
Visitors see: no change.
Check: the new header saves and shows the logo, menu and buttons in the editor.
Undo: bin the new header.

## 6. Pages

For each file in pages/, open the page with the ID in its top comment in the block editor. Replace everything in the code editor with the file (leave out the top comment) and save. Keep the slug. Saving makes a revision of the old content, which is the undo.

Do not click "Back to WordPress Editor" on an Elementor page: that takes the page off Elementor straight away and visitors would see the new content without its styles. If Elementor's panel covers the editor so the code editor can't be reached, write the content field through the staging site's content tools instead; that also leaves the Elementor layout in place.

Order: Home, Advanced Search, Destinations, Collections, About Us, Contact Us, Press and media, General Feedback, Data/Privacy enquiry, Property Requirements.
Visitors see: no change. Elementor keeps drawing its own layout while it is on, whatever is in the content field.
Check each page in the editor (the preview tab will still show the Elementor layout): one heading at the top, every section in order, wording as live, buttons pointing at the right pages. Full looks are checked after step 9.
Undo: the page's Revisions > restore the revision before yours.

## 7. Footer content

Open Patterns > "Site footer" (the theme's footer). Copy its content to a text file, then replace it with footer.html (leave out the top comment) and save. The pattern is only made once the theme is active, so do this straight after step 9.
Visitors see: no change (UiCore draws the footer until step 9).
Check: the pattern saves and shows four columns and the bottom line in the editor.
Undo: paste back the copied content.

## 8. Ready to switch

Check steps 2 to 7 are all done and note what is active now (theme and plugins), so step 9 can be reversed exactly.

## 9. Switch over

In this order, close together:

1. Switch off Elementor, Elementor Pro and SureDash, UiCore's plugin, and BlueWorx Labs | WordPress Enhancements (the theme refuses to switch on while it is active).
2. Activate the Enhance theme.
3. Appearance > Customise > Additional CSS (this is the Enhance theme's own, empty box): paste all of site.css and publish. UiCore's CSS stays saved with UiCore.
4. Publish the Sign up page (the new header's Register button points at it).
5. Spectra Pro > Headers: make "Hirasté header (new)" the default, shown on the whole site, and take the default off 4623.
6. Switch off UiCore Animate, UiCore Elements and Element Pack (they only served the old pages).
7. Settings > Property templates: switch on all four (search, listing, related, property page) and set the header picture to home_background.png (618), the one live uses.

Then do steps 3 and 7, and empty the host cache.

Visitors see: the new site from here on.
Check every rebuilt page against live screenshots on desktop and phone width: photo or orange title band, header see-through over photos and solid on scroll, sections, buttons, footer, the search form, a destination, a collection and a property page. Send a test enquiry on Contact Us and confirm it arrives. Make a test account on Sign up; it signs in and lands on /customer-dashboard/. Delete the test account afterwards.
Undo: activate the UiCore theme again, switch Elementor, Elementor Pro, SureDash, UiCore's plugin, UiCore Animate, UiCore Elements, Element Pack and WordPress Enhancements back on, switch the four Property templates off, make 4623 the default header again. Every Elementor page shows its old layout again, because its Elementor layout was never touched.

## 10. Other pages

Done after the switch, because they only look right on the new theme:

- Social Responsibility: add patterns/explore-cards.html at the end.
- Terms & Conditions and Privacy Policy: remove the spacer at the top, switch to the Legal template, and make Privacy's "Cookie Policy" heading level 2.
- Shop: put patterns/title-band.html at the very top (the orange title band with the page title).
- Settings > Reading: "Blog pages show at most" 12, as live.
- Saved Items: switch to draft (Favourites replaces it), or add a level 1 heading if it stays.

Visitors see: those pages tidied.
Check: each has exactly one main heading and no gap at the top.
Undo: Revisions > restore, and put the template back.

## 11. Retire SureDash pages and add redirects

Note the current status of Portal Login (4052) and Portal Register (4053), then switch both to draft. No redirects need adding: once those pages are drafts, the Hiraste plugin (0.20.0) sends /portal-login/ and /portal/ to the sign-in page, /portal-register/ to the published /sign-up/ page, and /portal/favourites/ to the dashboard's Favourites tab. It also points WordPress's own Register links at /sign-up/.

Visitors see: old portal links land on the new sign-in, sign-up and favourites screens.
Check: open each old address in a private window and confirm it lands on the new page.
Undo: publish 4052 and 4053 again (the plugin only redirects an address nothing else answers).

## 12. Menus and final look

Check: every link in the header drawer and footer opens a real page with no 404s; the blog list and a blog post look right (blog post styling has left the site CSS; see notes.md); nothing shows Elementor or UiCore leftovers; search and favourites work.

If something goes badly wrong at any point, restore the step 1 backup first and work out why afterwards.
