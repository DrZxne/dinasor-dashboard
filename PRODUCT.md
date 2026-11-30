# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
The Dinasor social media team: today the one person who runs it, later employees and replacements. They use it on phones and on desktop about equally: quick checks a few times a day on the phone (approve, schedule, handle "needs you" tasks such as posting a Snapchat story by hand), longer sessions on a computer (planning the week, composing, settings). Several people may be signed in at once with different roles (admin, editor, viewer). The current owner is a busy medical student; whoever holds the role next may have no context, so the tool must explain itself.

## Product Purpose
One private dashboard where Dinasor (ديناصور, a monthly coffee subscription app in Saudi Arabia: one free cup a day at any partner café) plans, approves and auto-publishes its posts and stories to Instagram, X and TikTok, with Snapchat as an assisted manual step until its API route exists. Success: about 10–15 minutes a day, nothing posted that breaks the brand rules, and a new employee can take over in minutes.

## Positioning
Not a generic scheduler: it knows Dinasor's rules (no prices or numbers in content, facts only from the What's-new log, Arabic text set in the real font on branded templates) and enforces them before anything can be approved. It belongs to the company, not to a person: own logins, roles, an activity trail and a handoff checklist.

## Operating Context
- Runs on the company PC (DESKTOP-8LHBIPG) and is reached over Tailscale at a private URL; installable as a phone app (PWA).
- Weekly rhythm: plan on Sunday, approve in one sitting, publish on schedule; daily check of today's posts, failures and "needs you" items.
- Time zone Asia/Riyadh.

## Capabilities and Constraints
- Publishing: Instagram and X direct; TikTok through Zernio; Snapchat manual (Zernio is not yet approved by Snap).
- Post kinds: post, story, reel, video. Stories go to Instagram and Snapchat only; X gets posts and videos.
- Approve is blocked while text contains a price, discount or number.
- Roles: admin (people, connections, keys), editor (create, edit, approve, schedule), viewer (read-only).
- Two edits of one post: the second save is refused and names who edited first.
- UI language: Arabic (RTL) and English (LTR), switchable per person. Brand content itself is always Arabic.
- Light and dark mode, plus a per-person theme choice.

## Brand Commitments
- "Espresso" style (chosen): bean #4A2A20, sunflower #FFC425, milk #FFF4E3, kraft #CDA06A, sage #8BA88A (mascot circle only). Font: Readex Pro (bundled in public/fonts). Style guide: docs/style-guide/index.html.
- Mascot stickers (a friendly dinosaur) in public/brand; wordmarks in cream, espresso and yellow.
- Voice: Saudi dialect, formal with a light touch, 1–2 emojis from ☕ 💛 🌿 👏 🙏 🦖.

## Evidence on Hand
- Real assets: logos, mascot stickers, the style guide, the template set (src/templates).
- No real post history or performance data is in the dashboard yet; screens must not show invented numbers as if real.

## Product Principles
1. Explain itself: every screen is usable by someone who joined today.
2. Guard the brand before speed: rules are enforced, not suggested.
3. Needs-you first: what a person must do now is the top of every day.
4. Company-owned: nothing depends on one person's phone, account or memory.
5. Quiet when fine, loud when broken: failures and reconnects are impossible to miss.

## Accessibility & Inclusion
- Full RTL/LTR correctness; Arabic-Indic and Latin digits both read correctly.
- Touch targets sized for one-handed phone use; WCAG AA contrast in both themes.
