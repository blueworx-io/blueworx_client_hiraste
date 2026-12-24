# Design screen settings for Hirasté

Set these on BlueWorx > Design on staging after installing the plugin and theme, before loading the pages. Every page, the header, the footer and the site CSS read their colours, fonts and sizes from here.

Values come from the live site (Elementor kit and UiCore settings), checked against the Figma file.

## Colours

| Setting | Value | What it is on live |
|---|---|---|
| Main colour | #255A6B | Teal: buttons, links, headings, footer background |
| Second colour | #E7A349 | Orange: connector lines, title bands, hover fill, footer icons |
| Third colour | #A4C7C4 | Mint: Property Requirements story cards |
| Fourth colour | #1E2328 | Near-black: box borders, card hover |
| Background | #FAF5EB | Cream page background |
| Text | #255A6B | Live body text is teal. If teal body text reads too light at small sizes, #1E2328 is the alternative |

Worked out by the theme, not set here:

- The pale orange band behind sections (#FAECDC on live) is the theme's Second colour tint. It is worked out from the orange, so it may come out a shade different from live. If it must match exactly, the plugin can set it through the theme's `blueworx_design_tokens` filter.
- Orange text (section headings like "DESTINATIONS") uses the theme's darker orange for text, because #E7A349 on cream fails the contrast check. It will look a little darker than live.

## Fonts and type

| Setting | Value |
|---|---|
| Heading font | Merriweather |
| Body font | Nunito Sans |
| Label font | Nunito Sans |
| Heading sizes | Standard |

- The Hirasté plugin (0.20.0 on) adds Merriweather, Nunito Sans and Square Peg to this font list, from font files it carries. Install the plugin first (runbook step 2), then pick Merriweather for headings and Nunito Sans for body and labels. If they are missing from the list, the plugin's font files are missing.
- Square Peg (the handwriting used for "Hand Picked Properties" and the sign-off) is not a theme font slot. The plugin gives it to the whole site as `--font-script`, which the site CSS uses. Leave it out of the three font settings.
- Figma's page title is 66px; the theme's Standard scale is smaller. Large is closer but makes every heading bigger. Standard is the safer pick; compare on staging.
- Live buttons have extra letter spacing. The theme has no named letter spacing, so it is dropped.

## Spacing, corners and buttons

| Setting | Value |
|---|---|
| Spacing | Standard |
| Corners | Square |
| Buttons | Square |

Live and Figma use square corners everywhere: fields, buttons, cards and boxes.

## Content width

| Setting | Value |
|---|---|
| Desktop width | 1280 |
| Tablet width | leave as default |
| Phone width | leave as default |

Live's content container is 1280px.

## Logo

| Setting | Media item |
|---|---|
| Logo | 4212, Hiraste_Header_Logo_Dark.svg (for the cream background) |
| Logo for dark backgrounds | 4214, Hiraste_Header_Logo_Light-1.svg |

The header file places both logos itself, so these are for the theme's own screens (sign-in, account, checkout).

## Social links

Leave empty for now: the footer's social icons are placeholders with no addresses. Fill in Facebook, Instagram and X here and in the footer once Hirasté gives the addresses.
