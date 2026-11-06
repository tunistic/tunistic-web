# Tunistic Capital — brand and design system

**Status:** placeholder brand, ready to build on. The direction, tokens and wordmark in this repo are
real and implemented; the copy they sit on is not. Nothing on the site is a claim about the firm.
**Owner:** TUN-3 (this doc). Copy and page structure are separate tickets. Vendor decisions (fonts,
analytics, embeds) are TUN-7; the system below assumes **none**.

## The direction: editorial restraint

A capital firm earns trust by not shouting. The site should read like a well-set quarterly note:
serif display type, a warm near-monochrome page, one deep accent, hairline rules and a lot of
whitespace. Typography does the work; there are no illustrations, gradients, drop shadows on
photographs or decorative colour. Restraint is the brand.

Three principles:

1. **Typographic first.** Hierarchy comes from size, weight and space, not from boxes or colour.
   If a change needs a new colour to read well, it is probably the wrong change.
2. **Quiet confidence.** Near-black ink on warm paper, one accent used sparingly. Nothing bright,
   nothing playful, nothing that would look dated in five years.
3. **Nothing unearned.** No invented claims, no stock imagery, no vendor pixels. Placeholder copy
   is marked as placeholder and will be replaced without touching the design system.

## Typography

System and self-hosted stacks only — no webfonts are requested, so there is no third-party font
vendor, no network dependency for text and no flash of unstyled text.

| Role | Token | Stack |
| --- | --- | --- |
| Display (headings, wordmark) | `--font-display` | `ui-serif, Georgia, "Times New Roman", "Nimbus Roman", Times, serif` |
| Body / UI | `--font-sans` | `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` |
| Metadata / code | `--font-mono` | `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace` |

### Scale

| Token | Size | Use |
| --- | --- | --- |
| `--text-2xs` | 12px | footer meta, legal |
| `--text-xs` | 13px | nav, kickers, card labels |
| `--text-sm` | 14px | footer, captions, buttons |
| `--text-base` | 17px | body |
| `--text-lede` | fluid 18 → 22px | standfirst under a heading |
| `--text-h3` | fluid 18 → 22px | sub-headings |
| `--text-h2` | fluid 22 → 30px | section headings |
| `--text-display` | fluid 36 → 56px | `h1` only |

Fluid sizes use `clamp(min, base + vw, max)` so they breathe between a phone and a wide desktop
without a separate mobile scale. Leading: `--leading-tight` (headings), `--leading-snug` (lede),
`--leading-normal` (body). Display tracking is slightly negative (`--tracking-display`); all-caps
metadata is tracked open (`--tracking-caps`).

Headings use the serif at weight 500; body and UI use the sans. Metadata (kickers, nav, footer
notes) is uppercase mono with open tracking — it reads as a label, not as prose.

## Colour

One accent, one warm neutral family. Values live as primitives (`--ink-*`, `--paper-*`, `--pine-*`)
and are only ever consumed through semantic names (`--color-text`, `--color-accent`).

| Semantic token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--color-bg` | `#faf9f6` warm paper | `#101613` | page background |
| `--color-surface` | `#ffffff` | `#151d19` | cards |
| `--color-surface-soft` | `#f2efe9` | `#1b2521` | hover / subtle fills |
| `--color-text` | `#121f1b` ink | `#f2f0ea` | body and headings |
| `--color-text-soft` | `#2c3b35` | `#c6cfc9` | secondary prose |
| `--color-muted` | `#5c6b64` | `#93a099` | labels, footer |
| `--color-line` | `#e4e0d8` | `#2a3631` | hairline dividers |
| `--color-line-strong` | `#cfc9bf` | `#3b4843` | button borders |
| `--color-accent` | `#1f5c4a` pine | `#8fc9b3` | one accent, links' focus, marks |
| `--color-accent-strong` | `#123a2f` | `#b6ddcb` | accent hover |

Light is the default; dark follows `prefers-color-scheme` with no toggle, script or storage. Body,
secondary and muted text all clear WCAG AA on their background in both themes; the accent is used
for small marks and focus rings, never as the only carrier of meaning.

## Spacing and layout

Spacing is a 4px base (`--space-1` = 4px through `--space-10` = 128px). Steps 1–4 space things
*inside* a component; 5–10 space *between* blocks. Prefer a token over a magic number.

- `--wrap` (1080px) is the content container; `--gutter` (`clamp(1.25rem, 4vw, 2rem)`) is its side
  padding, so the margin grows with the viewport.
- `--measure` (68ch) caps body and lede line length for readability.
- Radii are small (`--radius-xs` 2px to `--radius-md` 4px). Borders are always 1px hairlines
  (`--border-width`). Elevation is near-flat (`--shadow-sm`/`--shadow-md`); nothing floats.

### Responsive rules

- **Mobile-first, breakpoints on content.** Two in use: `30rem` (header wraps) and `52rem`
  (`.split` becomes two columns). Add a breakpoint only when content needs it.
- **Fluid before fixed.** Headings and the gutter use `clamp()` rather than stepping at a device
  width; the result is continuous, not jumpy.
- **One column, then grid.** `.split` is `1fr` until `52rem`, then `1fr 1fr`. Never rely on hover.
- **The header wraps, it does not hide.** Nav is a wrapping `flex` row, so no burger menu and no JS.
- **Touch targets** are at least 44px tall where interactive; nav links get vertical padding.
- **Motion is optional.** Transitions are 160ms and disabled under `prefers-reduced-motion`.

## Components

- **Header** (`.site-header`, `.nav`, `.brand`, `.nav-links`) — hairline bottom border, wordmark with
  the placeholder mark, wrapping uppercase nav. The current page is marked with
  `aria-current="page"` and an accent underline.
- **Hero** (`.hero`, `.hero h1`, `.kicker`, `.lede`) — the typographic opening: kicker, display
  heading, standfirst. No background art.
- **Card** (`.card`, `.notice`) — white surface, hairline border, tiny radius, near-flat shadow; the
  existing placeholder notices use it.
- **Button** (`.btn`, `.btn--primary`) — hairline ghost by default; filled pine for the single
  primary action on a page.
- **Footer** (`.site-footer`, `.footer`, `.placeholder-note`) — hairline top border, muted small
  text, mono placeholder note.
- **Utilities** — `.wrap`, `.section`, `.stack`, `.split`, `.rule`/`hr`, `.sr-only`, `.skip`.

## Logo and assets

`src/static/logo.svg` is a **placeholder** geometric “T” mark, nothing more. It is deliberately a
single solid shape so the header can use it as a CSS mask and recolour it with `--color-accent`
(and invert automatically in dark mode). It doubles as the favicon. Replace it in a later ticket
when a real kit or wordmark exists; nothing in the build needs to change.

The wordmark in the header is the site name set in `--font-display`, so it stays live text:
selectable, translatable and accessible, with no image needed.

## Do / don't

**Do**

- Do set hierarchy with the type scale and `--space-*` first.
- Do use the serif for display and the sans for body; keep them in their lanes.
- Do keep one accent and use it for small marks, focus and the single primary action.
- Do keep body text at or under `--measure` and respect the hairline/white-space rhythm.
- Do add a token before adding a value.

**Don't**

- Don't add a second accent, gradients, glow or large colour blocks.
- Don't use rounded, pill or floating cards, or heavy shadows.
- Don't set body copy in the serif or headings in all-caps.
- Don't load a third-party font, script or image, or add a vendor, without a TUN-7 decision.
- Don't put real numbers, client names or performance claims on the placeholder pages.

## Accessibility

- Colour pairs are AA for text; focus is a 2px accent outline with a 3px offset, visible on both
  themes.
- `.skip` link is the first focusable element; `<main id="main">` is the target.
- Meaning is never carried by colour alone (current nav also uses `aria-current`).
- System switches are respected: `prefers-color-scheme` and `prefers-reduced-motion`.

## Implementation notes

- Tokens are defined once in `src/static/styles.css`: primitives, then semantic aliases, then the
  dark theme, then base/layout/components/utilities. Components only reference semantic tokens.
- The shared layout in `scripts/build.mjs` sets the favicon and two `theme-color` metas (light and
  dark) alongside the stylesheet; the header and footer partials in `src/partials/` carry the
  wordmark and footer note.
- No JavaScript, cookies or third-party requests are introduced. `npm ci && npm run build` still
  produces the site, and `npm test` still passes.
