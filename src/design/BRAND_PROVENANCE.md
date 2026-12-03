# Brand provenance (prototype)

Capture date: 2026-12-03. Source: the public stylesheet linked from the public Beca Cometa home page (a Webflow-hosted `*.webflow.shared.*.css` file). Only CSS custom-property values and `font-family` names were read. No logo, image, font file or other asset was downloaded or copied.

## Verified (read from the public stylesheet)

| Token | Value | Used here as |
| --- | --- | --- |
| `--base-color-neutral--cometa-black` | `#000` | ink, header |
| `--base-color-neutral--cometa-white` | `#fff` | surfaces |
| `--base-color-brand--cometa-green` | `#60ffd4` | next action, selection, nav highlight |
| `--base-color-brand--cometa-pink` | `#ff68ff` | community feature, name accent |
| `--base-color-brand--cometa-yellow` | `#ffec00` | prototype banner, filters, pending |
| `--base-color-neutral--cometa-snow` | `#f3f3f3` | flat panels |
| `--base-color-neutral--cometa-charcoal` | `#757575` | dashed borders only (too light for small text on paper) |
| success / warning / error pairs | `#cef5ca`/`#114e0b`, `#fcf8d8`/`#5e5515`, `#f8e4e4`/`#3b0b0b` | status |
| `--base-color-system--focus-state` | `#2d62ff` | focus ring |
| radii | `1rem`, `1.5rem`, `2rem`, `4rem` | cards |
| borders | `.2rem`, `.25rem`, `.5rem` | strokes |
| font families named | `Wosker` (display), `Space Grotesk`, `Bitter` | see below |

Observed but not inspected visually: decorative planet/scribble SVG filenames and a marquee strip in the page markup. Existing site motion was **not** observed.

## Provisional (replace after brand review)

- **Display font:** `Wosker` is not available to this project. `Anton` (open license, bundled via `@fontsource`) stands in. This is a substitute, not the brand font.
- **Body / serif:** `Space Grotesk` and `Bitter` are the verified family names, bundled locally from `@fontsource`. Which elements the site uses each for was not verified.
- **Wordmark:** the header text "cometa·hub" plus a "marca provisional" tag. It is not a logo or a redraw of one.
- Paper background `#fbfaf6`, muted text `#5c5c5c`, offset shadows, spacing scale and every motion token are proposals.

All tokens live in `src/styles/tokens.css`, so swapping them is a single-file change.
