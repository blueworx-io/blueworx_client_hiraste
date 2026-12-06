### Added
- A plain search box on every page (0.15.0). It sits at the top of the page, searches property and destination names, and gives the same results as the Where box in Advanced Search. `[hiraste_simple_search]` puts one anywhere else; `add_filter( 'sl_esf_show_site_search', '__return_false' )` switches off the automatic one.

### Fixed
- Property and destination results were in the same order on every visit. A visit without an order number in the address used a seed made from today's date, so the order only changed at midnight, and a page cache kept even that. Now every such visit gets a new random order, the page is marked not to be cached (so the order can change), and the page links carry the order number so page 2 carries on from page 1. A search made from the search forms already had its own order number and still works as before; its page can still be cached.
- The shuffle now also applies to the standard WordPress results and destination, collection and amenity pages (the page's own list), not only the Elementor Enhanced Property Results widget. `add_filter( 'sl_esf_shuffle_main_query', '__return_false' )` turns that off.
- Pages opened without an order number now send `no-store` on every supported WordPress version (6.2 to 6.7 left it out for visitors who were not logged in).
- The standard-page shuffle keeps a page asked to sort (`orderby` in the address, one field or several) in that order and leaves feeds newest first. It is decided before the page is built, so every page link carries the order number and the no-store headers can still be sent. A site whose pages only show Elementor's Newest First list can keep those pages cacheable with `add_filter( 'sl_esf_shuffle_main_query', '__return_false' )`. A pending map can no longer take `no-store` away from a shuffled page.
- The shuffled order is now worked out from each property's ID and the order number, so page 2 always carries on from page 1 (the database's own random numbers could hand out the same sequence to different properties between requests).
- A page asked only for a direction (`?order=asc`) keeps that order instead of being shuffled.
- The search box shows the search words on pretty search addresses such as `/search/London/`.

### Added
- The simple search box can send searches to a custom results page, the same address as the Form Action of Advanced Search: `[hiraste_simple_search action="/results/"]`, or `add_filter( 'sl_esf_site_search_action', ... )` for the automatic box.
- A search box sent to a custom results page no longer adds `post_type=property`, which made WordPress look for a property there and answer 404. The results page's own query string (such as `?page_id=42`) is kept, because a browser drops it when a form is sent.
- A custom results page opens even when its own text does not hold the search words (WordPress used to look for the words in the page itself and answer 404). This also lets Advanced Search's Form Action point at a page. The site's static front page asked for by ID (`?page_id=2`) stays that page instead of being sent on to the site's own search. Search engines are asked not to index a results page opened with search words, as WordPress does for its own results.
- A shortcode's own `action=""` now comes before the `sl_esf_site_search_action` filter, which sets the automatic box's address.
- A feed asked for the shuffle by name (`?orderby=sl_esf_shuffle`) stays newest first.
- The search box's results address is read the way WordPress reads Advanced Search's Form Action: `https://...` or `//...` as given; `/results/`, `?page_id=42` or `#anchor` on this site; `results.php` on this site; anything else is another site's host name (`search.example.com/find/`). A page on this site is written with a leading `/`. The anchor is kept, and repeated names (`tag=a&tag=b`) and names with dots (`filter.type`) are sent as written.
- Shuffled lists are no longer kept in a persistent object cache: each order number is its own list and is rarely asked for twice.
- A sort link with a list for the direction (`?order[]=asc`) no longer raises a PHP warning.
- Asking for the shuffle by name in the address (`?orderby=sl_esf_shuffle`) is treated as no order at all, so it is shuffled and kept out of caches like any other.
