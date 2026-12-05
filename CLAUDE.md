# Dinasor (ديناصور): notes for Claude

Read this first in every Dinasor session. Keep it current: when a decision changes, update this file in the same session.

## Where everything lives
| Topic | File |
|---|---|
| Replies to comments and DMs | `playbooks/replies.md` |
| Making images, templates, mascot | `playbooks/images.md` |
| Videos, formats, cadence, weekly loop | `playbooks/videos-and-content.md` |
| New cafés and promos | `playbooks/new-cafe-and-promos.md` |
| Facts: cafés, promos, price (internal) | `content/whats-new.md` |
| Company info: what it is, cities, rules | `content/about-dinasor.md` (live copy: dashboard → What's new → About) |
| Brand style guide | `docs/style-guide/index.html` |
| Dashboard plan | `docs/2026-11-30-dashboard-design.md` |
When something new is learned (editing style, what worked, a new rule), update the matching playbook in the same session.

## The owner
- Runs all Dinasor social media alone (joined Nov 2026). Is a med student, very busy. Claude is the only teammate: **take the lead, keep replies short and save tokens.**
- Writes in English; brand content is Arabic (Saudi dialect).
- Won't always run Dinasor: everything we build is a **company tool** that several employees can use at once and that can be handed to a new person easily. No personal accounts or devices as dependencies; outside accounts use the company email.

## The product
- Dinasor is a **monthly coffee subscription app** in Saudi Arabia. Subscribers get **one QR code per day** for one free cup at any partner café (30 cups per month).
- Current price is in `content/whats-new.md` (internal only; see the evergreen rule).
- New partner cafés are added often; promos happen (for example Black Friday 2026).
- Accounts: **@dinasorapp** on TikTok, Instagram, Snapchat and X.

## Hard rules
- **Evergreen:** never put prices, discounts or plan numbers in posts, stories, videos or images. Replies never state prices either, public or DM; always point to the app.
- Facts (cafés, promos, prices) come only from `content/whats-new.md`. Never invent them.
- No AI-drawn Arabic text in images: generate photos without text, then set text with the real font in templates.
- Nothing that risks account bans (no scraping, bots or unofficial APIs).

## Brand: "Espresso" style (chosen)
- Style guide: `docs/style-guide/index.html` (published: https://claude.ai/artifact/7ySb4raW7TcUDuwLMhg4Dd).
- Colors: bean `#4A2A20` (main ground), sunflower `#FFC425` (accent, and ground for quizzes and polls), milk `#FFF4E3`, kraft `#CDA06A`, sage `#8BA88A` (mascot circle only). Font: Readex Pro.
- Story formats (from the 90-day schedule): coffee fact, quiz, this-or-that, true/false, question box, coffee glossary.
- Mascot stickers with transparent backgrounds: `assets/mascot/` (01-cutout … 08-running). Logos: `assets/brand/`.
- **UI rules (owner, 2026-12-04):** never browser-default controls (no native `<select>`, date/time inputs, `confirm()`/`alert()`, swipe-only filter rows). Use the custom ones: `Pick` dropdown and `useConfirm` dialog (`src/components/Pick.tsx`, `Confirm.tsx`), `DatePicker`/`RangePicker`, `FilterMenu`. Pages stay compact and clear: no big empty cards or oversized numbers; check phone width. It must never look cheap.
- Reply voice: the owner's Arabic customer-service guide in `playbooks/replies.md` (2026-12-04) rules every reply. White Saudi dialect, formal with a light touch, "we" voice, usually 1 emoji (max 2) from 🦖 ☕ 💛 🤍 🙌, gender-aware forms, no promised times or refunds. Complaints, money, partners, press and negativity always wait for a person.

## Images and video (Higgsfield)
- Higgsfield connector on claude.ai (works in every new session) plus the CLI in this container. Plus plan.
- Photo prompt base: warm low light, dark walnut, espresso-brown palette, one sunflower-yellow accent, no people, no logos, no text, empty space for the headline.
- Mascot reference: `assets/brand/mascot-original.png`. Use gpt_image_2_6 with a transparent background for stickers.

## The dashboard (Phase 1 live, 2026-11-30)
- Plan: `docs/2026-11-30-dashboard-design.md` (**approved 2026-11-30**).
- Runs on the owner's Windows PC (DESKTOP-8LHBIPG), installed at `Desktop\dinasor-dashboard` (live since 2026-11-30). Private UI: https://desktop-8lhbipg.tailde23ed.ts.net:7443 . Public Funnel: port **10000**, /media and /hooks only (8443 belongs to another project). Never touch the owner's other Tailscale ports (443, 8443, 8790).
- Ops: `SETUP.bat` (re-run after updates: git pull, then SETUP), `ADD-ADMIN.bat` (first admin / recovery), autostart task "Dinasor Dashboard" at Windows log-on, logs in `data\logs\server.log`.
- Connections (owner decision 2026-11-30, to skip developer-app setup): **Instagram and TikTok both via Zernio** (one Zernio account, 2 free slots; key in the PC's `.env`). X is paused: when wanted, add it to the same Zernio account ($6/mo + X per-post credit), never a second free Zernio account (ToS/ban risk). Direct Instagram (Meta app) and direct X code still exist under Settings → Advanced. Claude API for replies; Higgsfield for images.
- Snapchat (2026-12-01): through **bundle.social** (Snap-approved partner; Zernio's Snapchat is closed beta). Owner chose it over Ayrshare ($149/mo, no free tier): bundle.social Free = 20 posts/month and 5 Snapchat posts/day, Pro $100/mo. Settings → bundle.social key → Connect on the Snapchat row (Public Profile needed). Until connected, Snapchat posts stay "needs you" phone tasks. Code: `src/publish/bundle.ts`, `src/lib/bundle.ts`.
- Phase 1 built on branch feat/phase1: publishing (IG, X, Zernio/TikTok, Snapchat manual), scheduler, team logins, connections, UI (Today needs-you queue, Calendar, Composer, Review, Team, Activity, Settings; AR/EN, light/dark). Design record: PRODUCT.md, DESIGN.md. Handoff guide: docs/HANDOFF.md. Demo data for training/reviews: `DATA_DIR=<empty folder> npx tsx scripts/seed-demo.ts` + `DINO_NO_SCHEDULER=1`.
- Phases 2-4 built 2026-11-30: Inbox (IG comments+DMs, TikTok comments+DMs via Zernio (DMs since 2026-12-04: Business account only, 10 replies within 48 h of the customer's last message, shown in the chat), split view with the whole chat, Claude drafts, 14-day learning mode, opt-in auto-send), Overview + weekly report (Slack), weekly AI plan (Sun 20:00), What's new log, Web Push, nightly backups. Needs the Anthropic key (Settings) for drafts/plans/report text. Not built: Higgsfield photo generation (CLI not on the PC), X (paused), TikTok DMs (Zernio has them; not imported yet).
- Platform pages (2026-12-04, owner asked): `/platforms/<net>` per platform (sidebar "Platforms", phone "More"): Overview (period numbers, views per day, followers), every post with sort, that platform's comments and DMs (the Smart Inbox, filtered), and what's scheduled. Code: `src/app/platforms/[net]/page.tsx`, `src/lib/platform.ts`. Home account rows open them. New posts start as a reel (most common).
- Navigation (owner, 2026-12-04: "too much going on"): daily use is inbox, each platform, the overview and scheduling. Sidebar shows only Home, Messages, Calendar, Overview and the platforms (with a connection dot); everything else sits in a folded "More" group. Home = platforms table, what needs you, today + coming up. Phone: More page lists platforms first. Each person can reorder the sidebar by long-press and drag (desktop; also between the top list and More; Home can move but never into More), or via More → Customize sidebar on the phone. Saved per user in settings `nav_pins:<id>` and `nav_more:<id>` (`src/lib/navprefs.ts`, `src/components/Nav.tsx`). Don't add new pages to the default list without asking. Bulk select: Home "Needs you" (approve/delete posts) and Tasks (done/reopen/delete), `src/components/Bulk.tsx`.
- Inbox actions and AI on request (2026-12-05, owner: auto drafts wasted credits on wrong answers): sync no longer drafts replies, except for the WhatsApp bot or once auto-send is switched on. The ✨ AI button drafts for the message the person picks ("Replying to"), with an optional note for context (`src/lib/comment-actions.ts`, POST `/api/inbox/<id>/draft`). Comment actions through Zernio: like/unlike, hide/unhide, delete (asks first), pin (TikTok), reply in DM (Instagram, one per comment within 7 days). Instagram likes need the account connected in Zernio with Facebook login.
- Streamlining (2026-12-05, owner asked for "all six"): saved posting times (weekday + hour, team-wide, `src/lib/slots.ts`); autopilot and the batch view use the next *free* saved time. Batch: drop or pick 2+ files in the composer → one row each (caption by Claude, own date/time) → "Schedule all" (`src/components/BatchComposer.tsx`). Inbox moves to the next open chat after a reply or Complete; desktop keys J/K, R, E, Ctrl+Enter. Phone alerts only when a person is needed: keyword check (complaints, money, partners, press, QR) + handed-over chats, failed posts, Snapchat posts to put up by hand (`src/lib/alerts.ts`); praise stays quiet. Tasks and Campaigns stay out of the menu until first used (`unusedPages`).
- Security (2026-12-05, owner: "as secure as possible"): API keys, webhook links and account tokens are encrypted in the database (AES-256-GCM, key derived from SESSION_SECRET in `.env`; `src/lib/secret-box.ts`), so a copied DB or backup is useless alone. **Never change SESSION_SECRET** without re-pasting the keys in Settings. Security headers + CSP in `next.config.ts`; cross-site POSTs refused in `src/middleware.ts`; login lockout (`src/lib/login-guard.ts`: 5/min, 10/day → 1 h lock + push alert, 30 across names → all wait) and logins logged; new PINs 6–8 digits; uploads checked by their first bytes. Public Funnel (10000) serves only /hooks and /media (verified 404 elsewhere). Backups run daily from 3 AM or when the PC is next on. Keep `npm audit --omit=dev` at 0.
- Inbox split view (2026-12-04): list on the left, the whole chat on the right, loaded live from Zernio (both sides) with saved rows as fallback (`chatThread` in `src/lib/engage.ts`).
- Cafés and About (2026-12-05, owner asked): partner cafés come from the team's Google Sheet (shared by link; CSV export), synced every hour + "Sync now" (`src/lib/cafes.ts`, page `/cafes` under More). Sheet can be names only, or a header row Name/City/Instagram/Logo. Cafés missing from the sheet are kept as "left"; after the first sync, new/left cafés are logged in What's new. Logos: upload, a Logo link column, or the café's Instagram profile picture via bundle.social's official lookup (needs Instagram connected in bundle.social with Facebook login); otherwise a brand monogram. **About Dinasor** (what it is, cities, rules) is one editable text on What's new (`src/lib/about.ts`, setting `about_dinasor`), seeded from `content/about-dinasor.md`; replaces Settings' old "Info sheet". Every AI call gets About + the active café list (price lines filtered). **Where we are: Eastern Province only (Khobar, Dammam, Saihat); not Riyadh or Jeddah.**
- Next AI work proposed (not approved yet): a Brand page to teach the AI in the dashboard, and an Ask AI chat page (scripts, captions, ideas).
- Sprout Social parity built 2026-12-01 (owner asked for "all Sprout features"): Smart Inbox (filters, assign, tags, complete, saved replies, collision warning, history), Tasks, calendar list view + notes, Campaigns, Asset library, best times to post, UTM links, AI caption ideas, Reports (profiles, audience, posts, best times, inbox & team, tags & campaigns, CSV). Feature map and what can't be built: `docs/sprout-parity.md`. Our own Espresso look; never copy Sprout's name, logo or colours.
- Composer autopilot (2026-12-01): drop a video/photo → format (vertical video = reel), all connected accounts, next best time, auto hashtag sets, and (with the Anthropic key) Claude looks at 3 frames and writes the caption + picks hashtags. Hashtag sets live in settings (`src/lib/hashtags.ts`), editable in the composer; "From your posts" chips come from the content library.
- WhatsApp customer service (2026-12-01, owner: "all in the same dashboard"): through Zernio (same key; third account = $6/mo), no Meta developer app. Chats land in the Smart Inbox (`net=whatsapp`); bot with handoff and takeover (`src/lib/whatsapp.ts`, rules in `playbooks/replies.md`). Instant replies via Zernio webhook at public `/hooks/zernio/<secret>` (registered by Settings → WhatsApp → Check); 2-minute sync is the fallback. Cost check done: ours ≈ $7–20/mo vs WATI $59+, respond.io $159+.
- Multi-user: own name + PIN per person, roles admin/editor/viewer, activity log, handoff checklist (spec *Team use*, plan Task 9b).
- Owner's Claude subscription can't power the dashboard; there will be an "Ask Claude" button that opens the Dinasor project.

## Open items
- Owner: connect the WhatsApp number in Zernio (company Meta Business account) then Settings → WhatsApp → Check, and switch the bot on; switch accounts to Business; set up Tailscale on the phone; Meta developer and X developer accounts (Zernio done); paste the Claude API key (bought 2026-12-04; owner chose Claude over Gemini) into Settings and set a spend limit in the Anthropic console; info sheet (cafés, FAQ).
- Claude: analyze what works once the Anthropic key is in (posts are imported: a full year back, the most Zernio allows; `scripts/import-history.ts` re-runs it).
- Numbers (fixed 2026-12-04, owner: "post views and how many people we reached" matter most): **Post views** = views the accounts received each day, old posts included (TikTok `video_views` + Instagram `views` from Zernio account-insights), kept in `account_daily` by the hourly metrics job (`src/lib/account-daily.ts`; TikTok a year back, Instagram 90 days, 20 Instagram day-calls per run). **People reached** = Instagram unique reach per period (up to 90 days, cached 6 h in `reach_cache`); TikTok doesn't share reach or unique viewers. Never add up per-post reach as people. Likes/comments/shares still count posts published in the period (TikTok's account-level likes looked too low to trust). Periods the daily figures don't cover fall back to posts published, and the page says so.
