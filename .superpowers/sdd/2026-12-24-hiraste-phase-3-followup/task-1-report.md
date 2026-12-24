# Task 1 report: picture header on listing and search pages

Built
- `SL_ESF_Property_Templates::header_image_id()` (term featured_image if an attachment, else option `sl_esf_listing_header_image` if an attachment, else 0) and constant `HEADER_IMAGE_OPTION`.
- templates/property-results.php: header gets `sl-esf-page__header--picture` and a first-child `<img class="sl-esf-page__header-image">` when the ID is non-zero. Unchanged output when 0.
- Settings > Property templates: new "Default header picture" card (number field `listing_header_image`, preview, description) saved in the existing save handler/nonce.
- assets/sl-esf-property-cards.css: picture header (min-height 500px, 30% black overlay, white title, image behind via absolute + object-fit).

Tests
- New tests/listing-header.spec.js (6 tests): term picture, default fallback, list + search use default, no picture and no default gives plain header, non-attachment default ignored, settings save + preview + clear. All pass; no PHP notices checked.
- tests/property-templates.spec.js: 37 passed.

Decisions
- Switches turned on per request through the `sl_esf_builtin_template_on` filter, and the default picture faked per request with `pre_option_`, so no saved option needs restoring. Cleanup also deletes the listing header option.
- The settings save writes 0 if the field is empty (clears the default).
- Left an unrelated uncommitted change to docs/superpowers/plans/2026-12-23-hiraste-conversion.md alone.
- Not tested: phone layout of the picture header, the header with a search form over the picture (visual check).
