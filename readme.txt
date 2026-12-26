=== BlueWorx Labs | Hiraste Travel ===
Contributors: blueworx
Tags: elementor, search, property, filters
Requires at least: 6.2
Tested up to: 6.9
Requires PHP: 7.4
Stable tag: 0.21.1
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Hiraste Travel enhancements for Elementor and WordPress: property search, results, taxonomy ordering, and favourites.

== Description ==

BlueWorx Labs | Hiraste Travel adds Elementor widgets for property search, filtered property results, and related property items.

Current enhancements include:

* Elementor property search form.
* Simple search box on every page.
* Destination, collection, and amenity filters.
* Guest capacity filtering.
* Multi-unit search matching.
* Enhanced property results widget using an Elementor Loop Item template.
* Property related items widget for reviews and units with grid and carousel layouts.
* Property amenities widget using an Elementor Loop Item template with amenity icons.
* Drag-and-drop taxonomy ordering for destinations, collections, and amenities.
* Property favourites button shortcode saving to the ACF user field.
* Property count heading for search results and archives.
* Unit popup that loads the clicked unit's Elementor template.
* Read more toggle for long text blocks.
* Ad-free property map on search results and property pages.
* Locked Social Responsibility page layout built from section blocks (with Destinations and Collections cards).
* Locked List With Us page layout with an enquiry form made in SureForms.
* One-off fill-in of each unit's Property field from its property.
* Active Enhancements admin information page.
* Automatic updates from GitHub releases.

== Installation ==

1. Upload the plugin folder to the WordPress plugins directory.
2. Activate BlueWorx Labs | Hiraste Travel in WordPress admin.
3. Add the Search Form widget in Elementor.

== Changelog ==

= 0.21.1 =
* Changed: The customer dashboard page shows no site header or search strip; its own side menu has the way back home.

= 0.21.0 =
* Changed: The header, footer, search strip, headings and buttons look as they do on the live site.
* Changed: The site pages match the live site's sizes and spacing.
* Changed: Destination, collection and search pages, and their property cards, look like the live site.
* Changed: The property page looks like the live one, on computers and phones.
* Changed: The blog, its category pages and posts look like the live site (needs the matching theme release).
* Changed: The customer dashboard uses the Hirasté look, and Favourites has a heart icon.

= 0.20.4 =
* Fixed: Amenity icons drawn as SVG files no longer show as broken pictures.

= 0.20.3 =
* Fixed: The search strip sits above the site header again, as on the live site, instead of underneath it.

= 0.20.2 =
* Fixed: The old portal favourites address now opens the dashboard's Favourites tab instead of going round in circles.

= 0.20.1 =
* Added: Merriweather, Nunito Sans and Square Peg now come with the plugin, so they can be picked in the theme's Design screen. Nothing loads from Google.

= 0.20.0 =
* Added: Unit and review pages, which had nothing on them, now take visitors to their property.
* Added: Listing and search pages show a picture behind the heading, as the site does today.
* Added: The old portal sign-in, sign-up and favourites addresses keep working once the portal is switched off.
* Added: Hiraste's fonts can be picked in the theme's Design screen once their files are added.
* Changed: Result cards and "People Also Like" cards show what the site shows today.

= 0.19.0 =
* Added: New blocks for the search form, amenities, units and reviews, so those sections no longer need Elementor.
* Added: New blocks for collections and destinations, and for favourites.
* Added: Property pages can now be drawn by the plugin. Switch this on in Settings > Property templates.
* Added: Unit details open in a pop-up on the property page.
* Added: Saved properties now show in a Favourites tab in the account dashboard of the Enhance theme.
* Changed: Visitors who are signed out and press the heart are sent to sign in once the old portal is switched off. Until then they see the same message as before.

= 0.18.0 =
* Changed: Properties, units, reviews and their details now come from the Hiraste plugin, so ACF PRO can be removed.

= 0.17.0 =
* Changed: the vertical divider between sections (the shared Elementor widget, template 446) is now a plain CSS line instead of a turned picture, wherever Elementor shows it.

= 0.16.1 =
* Faster pages: block styles load only for the blocks on the page (SureCart checkout, cart, account, shop and product pages load as before), Google Fonts load as one request with only the weights used, the icon font shows a fallback while it loads, and the homepage hero image loads first and is never lazy-loaded. The search form's Guests and Units drop-downs are labelled for screen readers. Each speed-up can be switched off with a filter.

= 0.16.0 =
* New: search results, property listings and related properties can now be built in code, with no Elementor template (about 750 s, 710 s and 180 s to build before). Switch each on in Settings > Property templates; switch it off to go back. Also added the Property results and Related properties blocks and the [hiraste_property_results] and [hiraste_related_properties] shortcodes.

= 0.15.7 =
* Updated the shared page lock to 1.2.1. A client login can still change words, photos, links and lists, and show or hide a section. On Spectra sections it can no longer change the design, or widen a narrow section by accident. The editor now offers clients only standard, Spectra, SureForms and the site’s own blocks.

= 0.15.6 =
* Fix: clicking a unit on a property page shows its photos and details again, instead of an empty pop-up.

= 0.15.5 =
* Fix: List With Us matches the design: the hero shows the whole castle tower, the lines overlap the wide photo, the gaps around the three points and the form are as designed, the form has square boxes, plain labels with the star straight after the word, a plain Telephone box with no country picker and a slimmer Submit button, and the photos no longer show the page name when hovered.

= 0.15.4 =
* Fix: Social Responsibility and List With Us pages match the design more closely: the stray orange line at the top is hidden, headings and labels have the designed letter spacing, line height and gaps, the orange lines overlap the hero, photos and sand bands as designed, and the bullet lists show round bullets again. Social Responsibility also has its hero photo cropped to the top, no line before the wide photo, wider text columns and a bold closing line.

= 0.15.3 =
* Fix: when the hero is hidden on some screens, the theme's page title shows on just those screens, so each screen has one main heading.

= 0.15.2 =
* Fix: Social Responsibility and List With Us pages no longer show the theme's page-title bar above the hero, and their subheadings show in sentence case instead of capitals.

= 0.15.1 =
* Fix: the Site Kit analytics dashboard in the admin can no longer hold the server for minutes. Every call to Google now has a 12-second timeout, and one Site Kit request gets 15 seconds in total. A report that cannot load in time shows Site Kit's usual "could not load" message instead. Needs Site Kit 1.177.0 or newer; an older Site Kit shows an administrator a warning.

= 0.15.0 =
* A plain search box now shows at the top of every page (add [hiraste_simple_search] to put one elsewhere). It searches property and destination names and gives the same results as the Where box in Advanced Search. Property and destination results are now shuffled into a new order on every visit instead of one order for the whole day; a page opened without an order number is kept out of page caches so the order can change, and the page links carry the order number so page 2 carries on from page 1.

= 0.14.0 =
* New locked List With Us page layout and enquiry form. Start it from Pages > Add New with ?hiraste_layout=list-with-us added to the address. Hirasté can change the words, images and links, but cannot add, move or remove sections. If the enquiry form is deleted for good it is not made again by itself; an administrator can ask for it again with a POST to /wp-json/sl-esf/v1/list-with-us-form. The enquiry form (eight fields, six required) is made in SureForms the first time an administrator opens the dashboard with SureForms on; entries are kept in SureForms and each one is emailed to hello@hiraste.com.

= 0.13.0 =
* New locked Social Responsibility page layout. Start it from Pages > Add New with ?hiraste_layout=social-responsibility added to the address (the pattern inserter also offers it, but a page started that way is not locked until an administrator locks it). Hirasté can change the words, images and links, but cannot add, move or remove sections. Only pages made from this layout are locked; every other page on the site works as before. Its bundled photos keep working after the site moves to a new domain, the plugins folder moves, or the plugin folder is renamed.

= 0.12.0 =
* Faster search results and property pages. Matching properties by guests and units now reads its data in bulk instead of one property at a time. Map locations are no longer looked up on Google while a page is being built; they are fetched in the background instead. Looking up Elementor templates is done once per page, and a template can no longer end up rendering itself. Opening Elementor in admin does less work on every permission check. Pages waiting on a map lookup are also marked not to be cached by CDNs, the lookup still runs when WP-Cron is switched off, and a widget placed inside its own template now prints nothing.

= 0.11.0 =
* The name box and destination dropdown are now one "Where would you like to go?" box. After 3 letters it lists matching destinations and properties; picking one goes straight to its page. Pressing Search shows properties whose name matches plus every property in a matching destination.

= 0.10.1 =
* The property name box now looks the same as the rest of the search form.

= 0.10.0 =
* Visitors can now search for a property by name. Type all or part of a name into the new box on the search form; it works alongside the other filters and only searches properties.

= 0.9.0 =
* Properties now show their own map with no adverts, using OpenStreetMap. On search results, "View on map" slides the map open under the property. On a property page, add the [property_map] shortcode where the map should go; "View on map" there scrolls down to it.

= 0.8.1 =
* Fixed messy page links on search results.

= 0.8.0 =
* The plugin now updates itself from new releases, like the other BlueWorx plugins.

= 0.7.0 =
* Search results now show in a shuffled order for each search, so no property is always at the top. Paging through results never repeats or skips a property.

= 0.6.0 =
* Units now show which property they belong to, filled in automatically from each property's unit list.

= 0.5.0 =
* Moved the property count, unit popup, and read more features into the plugin (previously code snippets).

= 0.4.0 =
* Renamed plugin to BlueWorx Labs | Hiraste Travel.
* Moved the property favourites button into the plugin (previously a code snippet).
* Favourites CSS and JS now load from plugin assets only on pages using the button.

= 0.3.17 =
* Added drag-and-drop backend ordering for destinations, collections, and amenities.

= 0.3.16 =
* Added an administrator capability repair for property admin access.

= 0.3.15 =
* Fixed search cache refresh when properties or units are deleted.
* Updated taxonomy filters so different filter types narrow results together.
* Changed the search form to start without active guest or unit filters.

= 0.3.14 =
* Improved unit carousel looping so cards rotate continuously instead of snapping back.

= 0.3.13 =
* Added endless circular looping for unit carousels.

= 0.3.12 =
* Added caching for property unit filter matching.
* Removed the unused public search form nonce field.

= 0.3.11 =
* Hid empty destination and collection terms in Elementor Loop Grid taxonomy queries.

= 0.3.10 =
* Set Property Amenities icon images to 50px by 50px.

= 0.3.9 =
* Fixed Property Amenities titles inside archive result loop items.
* Added 10px gap and desktop/tablet left alignment for amenity image boxes.

= 0.3.8 =
* Added separate desktop, tablet, and mobile column controls with a 4-column option.
* Added custom amenity image box wrapper class and responsive alignment.

= 0.3.7 =
* Added an amenities limit setting.
* Improved amenity icon output when the Elementor image box template has no image markup.

= 0.3.6 =
* Added amenity icon support from the ACF featured_image field.
* Added title colour control for amenity image box titles.

= 0.3.5 =
* Removed amenities from the Property Related Items widget.
* Added a separate Property Amenities widget for assigned amenities in a loop grid.
* Updated related item carousels so they auto-rotate even when arrows and dots are hidden.

= 0.3.4 =
* Updated amenities in the Property Related Items widget to use the selected Elementor template while showing the correct amenity names.

= 0.3.3 =
* Added grid/carousel layout option to the Property Related Items widget.
* Added carousel arrows, dots, looping, and visible slide controls.

= 0.3.2 =
* Updated amenities in the Property Related Items widget to render directly from assigned taxonomy terms.

= 0.3.1 =
* Added Property Related Items Elementor widget.
* Added related reviews, units, and amenities display support.

= 0.3.0 =
* Added Enhanced Property Results Elementor widget.
* Added grid column, spacing, pagination, and no-results controls.

= 0.2.9 =
* Updated text domain format to use hyphens.
* Updated tested WordPress version.
* Cleaned search form request handling for plugin checker compliance.

= 0.2.8 =
* Added WordPress.org plugin header details.
* Updated text domain to match the plugin slug.
* Added readme.txt.

= 0.2.7 =
* Added Active Enhancements admin page.
* Improved guest and unit search filtering.
