# Design: Dinasor dashboard

Built world, recorded from the shipped code (`src/app/globals.css`, `src/components`). Brand source: `docs/style-guide/index.html` ("Espresso"). Product truth lives in `PRODUCT.md`.

## Idea
The day is a café order rail. What needs a person comes first as tickets to clear (approve, share to Snapchat, reconnect, publish a missed post); everything automatic stays quiet underneath. Connection health reads like transit lines.

## Colour
Tokens on `:root`, dark values under `[data-theme="dark"]` and `[data-theme="system"]` + `prefers-color-scheme: dark`.

| Token | Light | Dark | Job |
|---|---|---|---|
| `--bg` | #FBF6EE | #1C1411 | page ground |
| `--surface` | #FFFFFF | #271C18 | tickets, panels, inputs |
| `--fg` | #2B1D1A | #F6EDE1 | text |
| `--muted` | #6F5A4E | #BBA796 | secondary text (AA on ground) |
| `--line` / `--chip` | #E8DDCF / #F3EADC | #3B2C26 / #33251F | rules, chips |
| `--rail` | #4A2A20 (bean) | #140D0A | navigation rail, top bar, auth ground |
| `--ok` / `--bad` / `--wait` / `--hand` | greens, reds, ambers, kraft | lighter tints | state only |

Accent is per person (`data-accent`): **sun** #FFC425 (default), **kraft** #CDA06A, **sage** #8BA88A. Each carries `--on-accent` (text on the fill) and `--accent-text` (AA text on the ground). Accent marks the active nav item, the one primary action, the now-line, counts, focus and selection. Nothing else.

## Type
Readex Pro (self-hosted, `public/fonts`), Arabic and Latin subsets. Body 15px/1.6. h1 `clamp(1.45rem, 1.1rem + 1.2vw, 1.9rem)`, h2 1.05rem, labels .85rem/500. Times and counts use tabular numerals (`.num`, `time`). Dates: Gregorian calendar, Latin digits, month/day names localized (`ar-SA-u-ca-gregory-nu-latn`).

## Shape and depth
Cards 14px radius, controls 10px, chips and pills 999px. One soft shadow (`--shadow`), a lifted variant for floating things. No borders on cards; hairline `--line` rules between rows.

## Components
- **Shell:** bean rail at inline-start on desktop (brand, nav with needs-you count, line status, theme/language switch, person). Under 820px: bean top bar plus a bottom tab bar with a raised centre Compose button.
- **Ticket:** surface sheet with a perforated top edge, 44px state tile (colour = kind), title, one-line detail, actions at inline-end (below on phones).
- **Timeline:** time column + kind/status + caption + per-platform chips; the sunflower now-line splits past from upcoming.
- **Line status:** per platform a track: solid green running, dashed red stopped, dashed grey not connected, dotted kraft by hand.
- **Calendar:** week of day columns (Sunday first) or month grid; post cards with status dots per platform; drag to another day.
- **Composer:** kind and platform pills (impossible platforms disabled), template swatches, fields, live evergreen check (blocks approve and lists the offending tokens), Riyadh date/time, phone-frame preview at the real aspect.
- **Review:** full-screen, scroll-snap page per draft with an approve/edit rail; for phones.
- **Buttons:** primary (accent fill), dark (bean), default (surface + line), quiet (accent text).

## Motion
Tickets and toasts rise 10px on entry (transform only; content is visible from the first frame). Hover lifts on calendar cards. All motion off under `prefers-reduced-motion`.

## Direction and language
`<html dir>` follows the person's language (Arabic RTL default, English LTR). Layout uses logical properties; directional icons use `.flip` (forward) and `.back`.

## Don't
Gradients on text, glass, coloured side borders, hero metrics, invented numbers, emoji as icons (the authored set in `src/components/Icon.tsx` is the only icon source), AI-drawn Arabic in images.
