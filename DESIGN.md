# Design: Dinasor dashboard

Recorded from the shipped code (`src/app/globals.css`, `src/components`). Brand source: `docs/style-guide/index.html` ("Espresso"). Product truth: `PRODUCT.md`.

## Direction (owner, 2026-11-30)
"Make it look like an Apple app, modern and well made." Apple-grade structure in the Espresso brand: large titles, grouped inset sections, translucent materials, sliding segmented controls, gentle decelerating motion, generous space. The brand lives in the palette, the type (Readex Pro) and the mascot; the structure is native-app.

## Colour
Tokens on `:root`; dark under `[data-theme="dark"]` and `[data-theme="system"]` + `prefers-color-scheme: dark`.

| Token | Light | Dark | Job |
|---|---|---|---|
| `--bg` | #F3EFEA | #0F0B0A | grouped background |
| `--surface` / `--surface-2` / `--elev` | #FFF / #FAF8F5 / #FFF | #1B1513 / #231B18 / #2A211E | sections, wells, popovers |
| `--fg` / `--muted` / `--faint` | #1E1411 / #74655C / #A69990 | #F7EFE6 / #B4A396 / #6E5F56 | label / secondary / non-text |
| `--line`, `--fill`, `--fill-2` | bean at 11% / 7% / 12% | milk at 9% / 8% / 14% | separators, control tracks |
| `--material` | warm white 78% + blur | espresso 72% + blur | sidebar, top bar, tab bar |
| `--primary` / `--on-primary` | #3B2119 / milk | sunflower / espresso | primary buttons, selected nav, active metric |
| `--accent` | sunflower (or kraft / sage per person) | same | now-lines, badges, today, focus, selection |
| platform series | IG #eb6834, TikTok #2a78d6, X #1baf7a, Snap #eda100 | #d95926, #3987e5, #199e70, #c98500 | charts only; validated with the dataviz script (CVD ΔE ≥ 8.4) |

Post kinds in the calendar: story amber, post blue, reel/video orange; drafts hatched; failed/missed red.

## Type
Readex Pro, self-hosted. Large title `clamp(1.9rem, …, 2.35rem)` 700 −0.022em; section title 1.32rem 700; headline 1rem 650; body 16px/1.55; footnote .8rem. Tabular numerals for all times and numbers. Dates: Gregorian, Latin digits, localized names.

## Shape, depth, motion
Sections 22px radius, cards 18, controls 12, pills 99. Light: two soft shadow levels; dark: hairline rings instead of shadows. Motion uses `--glide` (cubic-bezier(.32,.72,0,1), decelerating, no overshoot): page content settles 10px into place (always visible), cards pop from 0.965, segmented thumbs slide, buttons press to 0.96, ring and share bars grow. Reduced motion turns it all off.

## Components
- **Shell:** translucent sidebar (264px) with the selected item as a filled pill; phone: translucent top bar + tab bar with a raised compose button and a "More" page.
- **Segmented control** (`Segmented.tsx`, `.segmented` with `--n`/`--i`): calendar view, overview period, inbox filter, composer visual source.
- **Calendar:** week = time grid (58px/hour, 24h, scrolls to now), posts placed at their minute in lanes, live now-line, drag to any day/time (15-min snap, ghost preview), click an empty slot to compose there; month = grid with up to 3 pills per day; phone = day strip + agenda. A platform filter row (All / Instagram / TikTok / Snapchat / X with counts for the period; icons only on phones) sits above every view (`?net=`).
- **Overview:** metric tiles that double as the metric picker; ring chart (2px gaps, hover tooltip, total + change in the centre) beside share rows with bars; top posts as thumbnail tiles; weekly report.
- **Inbox:** each item shows the post it belongs to (thumbnail + caption, tap to open), the comment as a bubble, and a reply box styled like a message composer.
- **Navigation (2026-12-01):** sidebar grouped Engage / Publish / Analyze / Workspace with a Compose button on top; line status hides on short screens.
- **DM chats (2026-12-01):** DMs from one chat are one card: newest message as the main bubble, earlier messages (and our replies) as smaller bubbles above it, "N new messages" in the header; DM avatar = initial on a stable token colour (no profile photos from Zernio). Counts and badges count chats.
- **Smart Inbox:** filter panel (status, assignee, network, type, tags; a scrolling chip row on narrow screens) beside the stream; each message has an assignee picker, tag chips, history, a collision warning, saved replies and Task / Complete / Send.
- **Reports:** a tab row of reports (`ReportsNav`) shared with Overview; `LineChart` (2.25px lines, crosshair tooltip, legend for 2+ series, kept LTR in Arabic); best-times heatmap scaled on slots with 2+ posts; sortable tables; CSV on every report.
- **Tasks, Campaigns, Asset library:** checklist rows with a round tick; campaign cards with a colour top edge; asset grid with inline name and tags.
- **Composer autopilot (2026-12-01):** a drop zone on top (primary-filled icon tile, sunflower ring on drag-over) and a step list with round status dots (done / working spinner / needs you); quick-hashtag set chips (filled when every tag is in) and outlined "from your posts" chips; inline set editor.
- **WhatsApp:** chat-mode strip on each WhatsApp message (green "bot is answering" / amber "with the team") with Take over / Hand back; Settings card with the bot switch and holding message.
- **Pickers (2026-12-01):** our own date, time and range pop-ups (`DatePicker.tsx`); no browser date/time inputs anywhere. Popover on desktop, sheet above the tab bar on phones. Reports have presets + "Custom" range (`?p=custom&from&to`, `src/lib/range.ts`).
- **Home (2026-12-01):** accounts strip (all-accounts card filled with primary, then one card per account: followers, change, all-time views, this week), "This week" metric tiles, then needs-you, tasks and top posts beside today, coming up, best times, what's new and line status.
- **Today:** needs-you cards in an auto-fit grid, day timeline with a now-line, line status.

## Don't
Coloured side stripes on cards, gradient text, glass as decoration (materials only on bars and the sidebar), invented numbers, emoji as icons (`Icon.tsx` is the icon set), AI-drawn Arabic.
