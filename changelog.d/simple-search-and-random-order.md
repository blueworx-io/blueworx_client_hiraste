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
- Shuffled lists are no longer kept in a persistent object cache: each order number is its own list and is rarely asked for twice.
- A sort link with a list for the direction (`?order[]=asc`) no longer raises a PHP warning.
- The search box's results address can be written as `?page_id=42`, `results/` or with a `#anchor`; the anchor is kept, repeated names (`tag=a&tag=b`) and names with dots (`filter.type`) are sent as written. Like Advanced Search's Form Action, the address must be one WordPress can open with the search words in it (a search or results template).
- Asking for the shuffle by name in the address (`?orderby=sl_esf_shuffle`) is treated as no order at all, so it is shuffled and kept out of caches like any other.
- A results address written as a host name with no scheme (`search.example.com/find/`) still opens that other site, as it did before.
