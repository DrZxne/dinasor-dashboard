# Dinasor Social Dashboard: Design

## Why
One person runs TikTok, Instagram, Snapchat and X for Dinasor, a monthly coffee subscription app in Saudi Arabia. Subscribers get one QR code per day for one free cup at any partner café (30 cups per month). The owner joined in November 2026. The goal is to spend as little time as possible, sign in once, and never switch between personal and Dinasor accounts. Claude acts as the only teammate: it drafts content, writes replies and reports.

## Goals
- One dashboard, opened from the phone or PC as an installed app.
- The 4 accounts are connected once; posting and replying happen from the dashboard.
- Content is planned weekly, approved in one sitting, then published on schedule (posts, stories, Reels, TikToks, Snap Stories, X).
- One inbox for comments and DMs, with AI replies in Dinasor's voice.
- Phone notifications only when something needs a person.
- About 10–15 min/day plus about 30 min on Sunday.
- **A company tool, not a personal one (owner request 2026-11-30):** several people can use it at once, and it can be handed to a new employee in minutes. See *Team use*.

## Non-goals
- Paid ads, influencer CRM.
- Inbox for Snapchat, and TikTok DMs in Saudi Arabia (no API exists). These get "open in app" buttons instead.

## Anti-goals (a failure even if it works)
- Anything that risks an account ban: scraping, unofficial APIs, browser bots, auto-follow or auto-like, cold DMs.
- Auto-replying to complaints, negative comments, partners or press.
- AI inventing prices, café names or promises.
- Arabic text drawn by AI inside images (text is always set with the real font).

## Approaches considered
| Decision | Options | Chosen | Why |
|---|---|---|---|
| Product | Own dashboard / Zernio's UI + bot / no-code + Sheets | Own dashboard | Only real all-in-one; branded templates |
| Platform access | Zernio for all / fully DIY / hybrid | Hybrid: IG + X direct, TikTok + Snap via Zernio | TikTok needs an audit for public posts; Snap is partner-only. Zernio's first 2 accounts are free, so it costs $0 |
| Snapchat (2026-11-30) | wait / unofficial tools / assisted manual | Assisted manual until Zernio gets Snap's approval | Zernio's Snapchat isn't approved by Snap yet (no date). At post time a "needs you" task opens the phone's share sheet with the media ready; one tap to Snapchat. Switches to automatic when Zernio connects |
| Hosting | Cloud ($5–25/mo) / owner's PC + Tailscale | PC + Tailscale (owner's choice) | No hosting cost; owner accepts that the PC must stay on |

## How it works
```
Phone / PC ──Tailscale (private)──► Dashboard on DESKTOP-8LHBIPG
                                      ├─ Instagram API (direct, Meta app in dev mode)
                                      ├─ X API v2 (direct, pay-per-use)
                                      ├─ Zernio API → TikTok, Snapchat
                                      ├─ Claude API (claude-opus-5-5): replies, captions, weekly plan
                                      ├─ Higgsfield CLI: photos/videos (logged in once on the PC)
                                      └─ Template renderer (HTML → PNG, Espresso style guide)
Internet ──Tailscale Funnel (only /media and /hooks)──► same app
```
- **Stack:** Node.js + Next.js, SQLite (one file), a background worker in the same process for schedules and inbox sync, and Playwright for rendering templates.
- **Own link, never touching other projects:** the PC already serves other projects over Tailscale. Dinasor gets its own ports: the private dashboard link is `https://desktop-8lhbipg.<tailnet>.ts.net:7443`, and a separate public Funnel port, **8443** (or **10000** if taken; the only extra ports Funnel allows), exposes only `/media` and `/hooks`. The setup script reads `tailscale serve status` first, only *adds* handlers for its own port, and never runs `serve reset` or edits other ports. Removing Dinasor removes only its own port.
- **Access:** `tailscale serve` gives private HTTPS on that port. It installs as an app (PWA) on the phone, with Web Push notifications (iPhone: add to Home Screen).
- **Public exposure:** Tailscale Funnel exposes only `/media/<random-id>` (Instagram must fetch images from a public link) and `/hooks/<secret>` (Meta webhooks). Everything else stays private to the owner's devices.
- **Login:** Tailscale limits access to the company's devices. On top of that, each person signs in with their own name and PIN (see *Team use*).
- **Always on:** Windows set to never sleep. The app auto-starts at boot (Task Scheduler). After downtime, overdue posts less than 2 hours late are published; older ones are flagged "missed, post now?"
- **Secrets:** machine settings live in a local `.env`; service keys (Zernio, Anthropic, Slack) are entered by an Admin in Settings and stored only on the PC. Never in the code.
- **Backups:** nightly copy of the database and media to a backup folder (Google Drive for desktop, if installed).
- **Time zone:** Asia/Riyadh.

## Screens
1. **Today (home):** what's posting today, "needs you" count, one-tap approvals, PC/connection health.
2. **Calendar:** week and month views, per-platform chips, drag to reschedule.
3. **Composer:** pick a template (6 story formats, post, X image, video cover), write or ask AI, generate a photo, preview per platform, schedule.
4. **Weekly plan:** every Sunday at 20:00 Claude drafts next week from the 90-day schedule, scripts and last week's results. Approve, edit or regenerate item by item.
5. **Inbox:** IG comments and DMs, X mentions and DMs, TikTok comments. Filters: needs you / auto-handled / all. Each item has an AI draft and a send button. TikTok DMs and Snapchat get "open in app" buttons.
6. **Overview & reports (owner request):** combined totals across all 4 accounts (followers, views, likes, comments, shares) with trends and per-platform breakdown; a weekly report of what went well, what didn't, top posts, and Claude's suggestions for next week.
7. **Settings:** connected accounts, voice rules, info sheet (prices, cafés, FAQ), auto-reply rules, posting times, API keys.
8. **Team (Admins):** people, roles, invites, and the handoff checklist.
9. **Activity:** who did what and when (created, edited, approved, published, replied, changed settings).

## Team use (owner request 2026-11-30)
The dashboard belongs to Dinasor, not to one person. Anyone can be added, removed or replaced without touching code.
- **Own login per person.** Each person signs in with their name and their own PIN. No shared PIN. Sessions last 30 days on a device.
- **Three roles:**
  - **Admin:** manages people, connections, keys and settings, plus everything an Editor can do.
  - **Editor:** creates, edits, approves and schedules posts, and answers the inbox.
  - **Viewer:** read-only access to the calendar, inbox and reports.
  The first person (created during setup) is an Admin. There must always be at least one Admin.
- **Adding someone:** an Admin opens Team → Add, enters a name and picks a role. The app shows a one-time invite link (valid 24 h). The new person opens it on their phone and sets their own PIN. To reach the dashboard at all, they also need Tailscale: the Admin invites their email to the company tailnet (the guide covers this).
- **Removing someone:** disabling a person signs them out on every device at once. Their history stays in Activity.
- **Who did what:** every post records who created it, who last edited it and who approved it, and replies record who sent them. The Activity page lists all of this. Post cards show the creator and approver.
- **Working at the same time:** several people can be signed in together. If two people edit the same post, the second save is refused with "edited by <name>, reload" instead of silently overwriting. The scheduler publishes each target once, however many people are online.
- **Company-owned accounts:** every outside account (Meta developer app, X developer, Zernio, Anthropic, Tailscale, Slack, Higgsfield) is created with a Dinasor company email, never a personal one. Where a service supports team members (Meta app roles, Zernio team, Anthropic organization, Tailscale admins), at least two people hold admin access.
- **Handoff in minutes:** Team → Handoff is a checklist: (1) add the new person as Admin, (2) they sign in, (3) transfer or share each company account in the list, (4) remove yourself. Mirrored in `docs/HANDOFF.md` (Arabic and English). No terminal or code is needed after the first setup.
- **Simple by default:** Arabic UI, one screen per job, plain labels, help text on every connection step. The app works the same for whoever is signed in. Nothing is tied to one person's phone or accounts.

## Replies
- Voice rules from the style guide: Saudi dialect, formal with a light touch, 1–2 emojis from a fixed list, gender-aware forms, facts only from the info sheet.
- Claude returns: reply, auto-send or wait-for-owner, and a short reason.
- **Learning mode (first 2 weeks):** nothing is auto-sent. The owner reviews every draft, and edits are saved as examples. After that, auto-send is switched on for simple categories.
- Platform windows are respected: IG 24h (7 days for human-agent replies), TikTok 48h.

## Content pipeline
Plan item → caption and on-image text (Claude) → photo (Higgsfield, no text, empty space for the headline) → template render (real font, logo, mascot) → owner approves → publish at the scheduled time → status and errors appear in Today.

## Staying up to date: the "What's new" log
- One place in the dashboard where the owner logs changes in one line from the phone, for example "added Café X in Khobar", "Black Friday promo 25–30 Nov", "price change", "café Y left". Claude turns each line into a structured entry (type, café, dates).
- Promos have start and end dates and drop out of AI context automatically once they expire.
- Every reply, caption and weekly plan reads the current facts from here plus the info sheet, so Claude is never out of date.
- **New café → content kit:** logging a new café automatically drafts an announcement post, a story, and a collab video script (tagging the café) for approval.

## Evergreen rule (no numbers in content)
- Posts, stories, videos and images never mention prices, discounts or plan numbers, so content still holds up when prices change.
- Replies never state prices, public or DM; they point to the app.
- Content checks automatically flag any price or number before approval.

## Content library and learning
- Accounts: @dinasorapp on TikTok, Instagram, Snapchat and X.
- Import Dinasor's past posts and videos with their performance (IG/X APIs, Zernio for TikTok/Snap), going back to at least November 2026.
- Claude tags each one (format, hook, topic, café) and keeps a "what works" summary that feeds the weekly plan and future video-idea sessions.

## Notifications
- **Slack (owner request):** the weekly report and optional alerts (failed posts, needs-you items) are posted to a chosen Slack channel through a Slack incoming webhook URL entered in Settings. Outbound only, so it works from the PC.
Needs-you inbox items, failed posts, the PC coming back online with missed items, the daily brief at 09:00, and the weekly plan ready on Sunday.

## Costs (monthly)
Hosting $0 · Tailscale $0 · Zernio $0 (2 accounts) · X API about $1–5 · Claude API about $10–35 · Higgsfield: existing Plus plan.

## Owner setup (once, in order)
1. Instagram and TikTok switched to Business accounts; Snapchat Public Profile.
2. Tailscale installed on the PC and phone, same account.
3. Meta developer app (guided), X developer account, Zernio account with TikTok and Snap connected, Anthropic API key.
4. Run the setup script on the PC; sign in to Higgsfield there (normal browser login).
5. Open the dashboard → Settings → connect Instagram and X, paste the keys, fill in the info sheet.

## Build phases
1. App shell, Settings, account connections, calendar and publishing (IG, X, Zernio).
2. Inbox and AI replies (learning mode).
3. Weekly AI plan and image pipeline (Higgsfield + templates).
4. Reports, push notifications, backups, polish.

## Left to the builder
Exact libraries, DB schema, polling intervals (inbox about every 2 min where webhooks aren't available), the retry policy, and how code is delivered to the PC (a private GitHub repo if the owner has one, otherwise a zip in the Dinasor Drive folder plus `setup.ps1`).
