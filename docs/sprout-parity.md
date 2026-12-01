# Sprout Social features in the Dinasor dashboard

Owner request (2026-11-30): "all the features Sprout provides". We match Sprout's workflows and information layout in our own Espresso design. Sprout's name, logo, colours and code are not copied. Built from Sprout's public feature pages and our own data (Zernio, the content library, the inbox).

| Sprout feature | Here | Where |
|---|---|---|
| Smart Inbox (one stream, all networks) | Built | `/inbox` (`src/lib/engage.ts`, `SmartInbox.tsx`) |
| Inbox filters (network, type, status), search | Built | filter panel + search box |
| Message completion | Built | Complete / Reopen, bulk Complete |
| Assign to teammate | Built | per message and in bulk; "Me" / "Unassigned" filters |
| Message tags | Built | tags on messages, tag filter |
| Collision detection | Built | "X is replying" (90 s heartbeat, `replying` table) |
| Contact view / conversation history | Built | "History" on each message |
| Saved replies | Built | Saved replies panel; prices are refused |
| AI reply drafts, auto-replies | Built earlier | needs the Anthropic key |
| Tasks | Built | `/tasks`, "Task" button on messages |
| Publishing calendar (week, month, list) | Built | `/calendar?view=week|month|list` |
| Calendar notes | Built | note chips above the calendar |
| Approval workflows | Built earlier | drafts → approve; `/review` |
| Optimal send times | Built | Reports → Best times; chips in the composer |
| Campaign planner | Built | `/campaigns` (scheduled and past posts, results) |
| Asset library | Built | `/library` (names, tags, "Use" → composer) |
| URL tracking (UTM) | Built | composer → Tracked link |
| AI Assist captions | Built | composer → Suggest captions (needs the Anthropic key) |
| Profile performance report | Built | `/reports?r=profiles` |
| Audience growth report | Built | `/reports?r=audience` (history starts at connection) |
| Post performance report | Built | `/reports?r=posts`, sortable |
| Inbox / team report (response time) | Built | `/reports?r=inbox` |
| Tag report | Built | `/reports?r=tags` (AI tags, campaigns, media type) |
| Report export | Built | CSV on every report |
| Weekly report to Slack | Built earlier | Sunday 19:00 |
| Mobile app | PWA + push | add to home screen |
| Hashtag groups / suggestions | Built | composer quick hashtags (sets + "from your posts"), AI picks |
| WhatsApp customer care | Built | Smart Inbox `net=whatsapp`, AI bot with handoff and takeover (via Zernio) |
| Shared calendar for outside reviewers | Not built | the private UI is tailnet-only; would need a new public Funnel path (owner decision) |
| Link in bio page | Not built | same reason as above |
| Social listening, competitor reports, review management | Can't build safely | Zernio doesn't provide the data; scraping risks bans |
| Employee advocacy, influencer marketing, paid ads | Not relevant now | small team, organic only |
| Snapchat publishing | Built | through bundle.social (Stories + Spotlight); analytics not yet |
| X analytics | Waiting | X paused |
