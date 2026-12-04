### Added
- A plain search box on every page (0.15.0). It sits at the top of the page, searches property and destination names, and gives the same results as the Where box in Advanced Search. `[hiraste_simple_search]` puts one anywhere else; `add_filter( 'sl_esf_show_site_search', '__return_false' )` switches off the automatic one.

### Fixed
- Property and destination results were in the same order on every visit. A visit without an order number in the address used a seed made from today's date, so the order only changed at midnight, and a page cache kept even that. Now every such visit gets a new random order, the page is marked not to be cached (so the order can change), and the page links carry the order number so page 2 carries on from page 1. A search made from the search forms already had its own order number and still works as before; its page can still be cached.
