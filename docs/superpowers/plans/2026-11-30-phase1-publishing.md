# Phase 1: Shell, Connections, Calendar and Publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A dashboard running on the owner's Windows PC, reachable over Tailscale, that connects Instagram, X, TikTok and Snapchat once, renders Espresso-template images, and publishes scheduled posts and stories automatically.

**Architecture:** One Node process: a Next.js (App Router) app plus an in-process scheduler started by a custom `server.ts`. SQLite (one file in `data/`) holds accounts, posts and media. Platform publishing goes through one `Publisher` interface with three adapters (Instagram direct, X direct, Zernio for TikTok and Snapchat). Templates are HTML rendered to PNG with Playwright. A PowerShell setup script wires Tailscale on dedicated ports and autostart.

**Tech Stack:** Node 22, TypeScript, Next.js 15, better-sqlite3, Vitest, Playwright (Chromium), zod, PowerShell 5+ (setup only).

**Spec:** `docs/2026-11-30-dashboard-design.md` (approved). Brand rules: `CLAUDE.md`, `playbooks/images.md`.

## Global Constraints
- App listens on `127.0.0.1:3100` only; never on 0.0.0.0.
- Private UI: `tailscale serve --https=7443`. Public: Funnel on **8443** (or **10000** if 8443 is used), exposing only `/media/*` and `/hooks/*`. Setup must never run `tailscale serve reset` or change other ports.
- Time zone `Asia/Riyadh` for all display and scheduling input; store UTC ISO strings.
- Overdue posts: publish if ≤ 2 h late; otherwise status `missed` (no auto-post).
- Retries: up to 3 attempts per target, 5 min apart; then status `failed`.
- Evergreen: approval is blocked while text or on-image text contains a price or number (see Task 5).
- Secrets only in `.env` (git-ignored). Media IDs are random 24-char URL-safe strings.
- Templates use Readex Pro and colors bean `#4A2A20`, sunflower `#FFC425`, milk `#FFF4E3`; sizes story 1080×1920, feed 1080×1350, X 1600×900.
- UI copy is Arabic (RTL) except technical labels.
- **Company tool, many users (owner request 2026-11-30):** every action is done by a signed-in person with a role (admin/editor/viewer); see spec *Team use* and Task 9b. Nothing may depend on one person's phone, email or accounts.

## Review Focus
1. PC was off for hours, so many posts are overdue at boot → only those ≤ 2 h late publish; the rest become `missed`, none twice (Task 9 test `boot after long downtime`).
2. A token expires or is revoked → the target fails with a clear "reconnect Instagram" message, not a crash loop (Task 6/7 test `401 marks reconnect_needed`).
3. Instagram container still processing a video → poll until FINISHED (max 5 min) before `media_publish`; on ERROR, fail with the platform's message (Task 6 test).
4. Arabic-Indic digits (٠-٩) and words like «ريال», «خصم», «%» slip past a digits-only check (Task 5 tests).
5. A Funnel request to a private route → 401, never the UI (Task 3 test `public paths only`).

---

### Task 1: Scaffold and config

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `server.ts`, `src/lib/config.ts`, `.env.example`, `vitest.config.ts`
- Test: `tests/config.test.ts`

**Interfaces:**
- Produces: `loadConfig(env = process.env): Config` where `Config = { port: number; publicBaseUrl: string; pinHash: string; sessionSecret: string; dataDir: string; igAppId?: string; igAppSecret?: string; xClientId?: string; xClientSecret?: string; zernioApiKey?: string; anthropicApiKey?: string }`. Throws `ConfigError` listing every missing required key (`PUBLIC_BASE_URL`, `PIN_HASH`, `SESSION_SECRET`).

- [ ] **Step 1:** `npx create-next-app@15 . --ts --app --src-dir --no-tailwind --eslint --import-alias "@/*"` (keep existing files), add `better-sqlite3 zod playwright`, dev `vitest tsx @types/better-sqlite3`. Scripts: `"dev": "tsx server.ts"`, `"start": "NODE_ENV=production tsx server.ts"`, `"test": "vitest run"`.
- [ ] **Step 2: Failing tests** in `tests/config.test.ts`: `loads defaults` (port 3100, dataDir `./data`); `throws listing all missing keys` (message contains `PUBLIC_BASE_URL`, `PIN_HASH` and `SESSION_SECRET`); `rejects non-https publicBaseUrl`.
- [ ] **Step 3:** Run `npx vitest run tests/config.test.ts`; expect FAIL.
- [ ] **Step 4:** Implement `loadConfig` with zod. `server.ts` creates the Next app, listens on `127.0.0.1:${port}`, then calls `startScheduler()` (stub until Task 9).
- [ ] **Step 5:** Tests pass; `npm run dev` serves the Next page on 3100.
- [ ] **Step 6:** Commit `feat: scaffold app and config`.

### Task 2: Database

**Files:**
- Create: `src/lib/db.ts`, `src/lib/repo.ts`
- Test: `tests/repo.test.ts`

**Interfaces:**
- Produces: `openDb(file: string): Database` (runs migrations; `:memory:` allowed).
- Tables: `accounts(platform PK: 'instagram'|'x'|'tiktok'|'snapchat', handle, token_json, status: 'connected'|'reconnect_needed', updated_at)`; `media(id PK, path, mime, width, height, created_at)`; `posts(id PK, kind: 'post'|'story'|'reel'|'video', caption, scheduled_at, status: 'draft'|'approved'|'scheduled'|'publishing'|'published'|'partial'|'failed'|'missed', created_at)`; `post_media(post_id, media_id, position)`; `post_targets(post_id, platform, status: 'pending'|'published'|'failed', attempts INT, next_attempt_at, remote_id, error)`; `settings(key PK, value)`.
- Repo functions: `createPost(db, input: NewPost): Post`, `listPostsBetween(db, fromIso, toIso): Post[]`, `setPostStatus(db, id, status)`, `dueTargets(db, nowIso): DueTarget[]`, `recordAttempt(db, postId, platform, result: PublishResult)`, `getAccount(db, platform)`, `saveAccount(db, Account)`.

- [ ] **Step 1: Failing tests:** `creates post with targets` (two platforms → two pending targets); `listPostsBetween is inclusive and ordered`; `dueTargets only returns scheduled posts whose time <= now and next_attempt_at <= now`.
- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement (WAL mode; migrations as ordered SQL strings with `PRAGMA user_version`). **Step 4:** Pass. **Step 5:** Commit `feat: sqlite schema and repo`.

### Task 3: PIN login and public-path guard

**Files:**
- Create: `src/lib/auth.ts`, `src/middleware.ts`, `src/app/login/page.tsx`, `src/app/api/login/route.ts`, `scripts/hash-pin.ts`
- Test: `tests/auth.test.ts`

**Interfaces:**
- Produces: `hashPin(pin): string` (scrypt, `salt:hash`), `verifyPin(pin, stored): boolean`, `signSession(secret, issuedAt): string`, `verifySession(secret, token, now): boolean` (30-day expiry), `isPublicPath(pathname): boolean` (true only for `/media/…`, `/hooks/…`, `/login`, `/api/login`, `/manifest.webmanifest`, `/icons/…`).

- [ ] **Step 1: Failing tests:** `verifyPin accepts correct, rejects wrong`; `session expires after 30 days`; `public paths only` (`/media/abc` true, `/hooks/x` true, `/`, `/settings`, `/api/posts` false, `/media/../settings` false).
- [ ] **Step 2–4:** FAIL → implement (middleware redirects non-public, unauthenticated requests to `/login`; API routes get 401) → PASS.
- [ ] **Step 5:** Commit `feat: pin login and public path guard`.

### Task 4: Media store and template renderer

**Files:**
- Create: `src/lib/media.ts`, `src/lib/render.ts`, `src/templates/*.html` (story-fact, story-quiz, story-thisorthat, story-truefalse, story-question, story-glossary, feed-post, x-card, video-cover), `public/brand/*` (copy from `assets/brand` and `assets/mascot`), `src/app/media/[id]/route.ts`
- Test: `tests/render.test.ts`, `tests/media.test.ts`

**Interfaces:**
- Produces: `saveMedia(db, dataDir, bytes: Buffer, mime): Media`; `mediaUrl(cfg, id): string` → `${publicBaseUrl}/media/${id}`; `renderTemplate(db, cfg, templateId: TemplateId, fields: Record<string,string>, photoMediaId?: string): Promise<Media>`.
- Templates are copied from the markup in `docs/style-guide/index.html` (same classes and tokens), at real pixel sizes, with `{{field}}` placeholders (HTML-escaped).

- [ ] **Step 1: Failing tests:** `story-fact renders 1080x1920 png`; `video-cover uses photo and keeps headline`; `fields are html-escaped` (`<b>` is not rendered as a tag); `GET /media/:id streams file with correct mime and 404 for unknown id`.
- [ ] **Step 2–4:** FAIL → implement (one shared Chromium browser, `waitUntil: 'networkidle'`, fonts bundled locally in `public/fonts` so rendering works offline) → PASS.
- [ ] **Step 5:** Commit `feat: media store and espresso templates`.

### Task 5: Evergreen checker

**Files:**
- Create: `src/lib/evergreen.ts`
- Test: `tests/evergreen.test.ts`

**Interfaces:**
- Produces: `findEvergreenIssues(text: string): { match: string; reason: 'number'|'price'|'discount' }[]`.

- [ ] **Step 1: Failing tests:** `«بأقل من ٤ ريال»` → issues include `٤` and `ريال`; `"119 SAR"` → price; `«خصم ٢٠٪»` → discount + number; `«اختبر نفسك»` → []; `«V60»` → [] (allowlist: `V60`, `24/7` is NOT allowed); `«قهوة 3 in 1»` → number.
- [ ] **Step 2–4:** FAIL → implement (digits 0-9 and ٠-٩, words ريال/ر.س/SAR/sar/درهم, خصم/تخفيض/%/٪/off; small allowlist array) → PASS.
- [ ] **Step 5:** Commit `feat: evergreen content check`.

### Task 6: Publisher interface and Instagram adapter

**Files:**
- Create: `src/publish/types.ts`, `src/publish/instagram.ts`
- Test: `tests/publish/instagram.test.ts` (mocked `fetch`)

**Interfaces:**
- Produces: `interface Publisher { platform: Platform; publish(job: PublishJob): Promise<PublishResult> }`; `PublishJob = { kind; caption: string; mediaUrls: string[]; mimeTypes: string[] }`; `PublishResult = { ok: true; remoteId: string } | { ok: false; error: string; reconnect?: boolean; retryable: boolean }`.
- `createInstagramPublisher(account: Account, fetchFn = fetch): Publisher` using Instagram API with Instagram Login on `https://graph.instagram.com/v23.0` (confirm the current version in Meta's changelog before coding): single image → `POST /{ig-id}/media {image_url, caption}`; story → `media_type=STORIES`; reel/video → `media_type=REELS, video_url`; carousel → children `is_carousel_item=true` then `media_type=CAROUSEL`; poll `GET /{container}?fields=status_code` every 5 s until `FINISHED` (max 5 min); then `POST /{ig-id}/media_publish {creation_id}`.

- [ ] **Step 1: Failing tests:** `publishes single image`; `publishes story with STORIES type and no caption`; `waits for video container FINISHED`; `container ERROR returns failure with platform message, retryable false`; `401 marks reconnect_needed`; `5xx is retryable`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: instagram publisher`.

### Task 7: X adapter

**Files:**
- Create: `src/publish/x.ts`
- Test: `tests/publish/x.test.ts`

**Interfaces:**
- Produces: `createXPublisher(account, fetchFn = fetch): Publisher`. Media: `POST https://api.x.com/2/media/upload` (simple upload for images; chunked INIT/APPEND/FINALIZE for video, poll `processing_info`), then `POST https://api.x.com/2/tweets {text, media:{media_ids}}`. OAuth 2.0 user token with refresh (scopes `tweet.read tweet.write users.read media.write offline.access`); refreshes once on 401, then reports `reconnect`.

- [ ] **Step 1: Failing tests:** `posts text with image`; `refreshes token once on 401 then succeeds`; `second 401 marks reconnect_needed`; `caption over 280 chars fails before any API call`; `stories are skipped for X (target not created)`, asserted in repo-level helper `targetsFor(kind)`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: x publisher`.

### Task 8: Zernio adapter (TikTok, Snapchat)

**Files:**
- Create: `src/publish/zernio.ts`
- Test: `tests/publish/zernio.test.ts`

**Interfaces:**
- Produces: `createZernioPublisher(platform: 'tiktok'|'snapchat', apiKey, accountId, fetchFn = fetch): Publisher`. Base `https://zernio.com/api/v1`, header `Authorization: Bearer <key>`.
- **Step 0 (before tests):** read `https://docs.zernio.com/api-reference` for the exact create-post body, media upload flow, TikTok fields (`content_posting_method: "DIRECT_POST"`, privacy, allow comments) and Snapchat Story vs Spotlight fields. Write the confirmed request shapes as fixtures in the test file.

- [ ] **Step 1: Failing tests:** `tiktok video uses DIRECT_POST`; `snapchat story posts as story`; `snapchat spotlight for kind video`; `api error message surfaced`; `429 is retryable`.
- [ ] **Step 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat: zernio publisher for tiktok and snapchat`.

### Task 9: Scheduler

**Files:**
- Create: `src/lib/scheduler.ts`; modify `server.ts`
- Test: `tests/scheduler.test.ts`

**Interfaces:**
- Consumes: `dueTargets`, `recordAttempt`, `setPostStatus`, the `Publisher`s, `mediaUrl`.
- Produces: `runDue(db, cfg, publishers: Record<Platform,Publisher>, now: Date): Promise<RunReport>`; `startScheduler(): () => void` (runs `runDue` every 60 s; once at boot).
- Rules: lateness > 2 h → post `missed`, no publish; failure → `attempts+1`, `next_attempt_at = now+5min` while retryable and attempts < 3, else target `failed`; post status = `published` if all targets are, `partial` if some are, `failed` if none are; `reconnect` results set the account to `reconnect_needed` and fail the target without retry.

- [ ] **Step 1: Failing tests:** `publishes due post to all targets`; `boot after long downtime` (posts 30 min late → published, 3 h late → missed, never published twice when run twice); `retries 3 times then fails`; `partial when one platform fails`; `reconnect stops retries`.
- Pass `idempotencyKey: `${postId}:${platform}`` in every `PublishJob` (Zernio dedupes on it). X publisher's `onToken` must `saveAccount` the rotated tokens; pass `clientId/clientSecret` from config.
- **Snapchat (2026-11-30):** Zernio can't connect Snapchat yet (Snap hasn't approved Zernio's app: `403 PLATFORM_BETA_RESTRICTED`, no date). Without a Snapchat publisher, its targets become `manual` (a "needs you" task); the post's status ignores manual targets. Task 11 adds "Share to Snapchat" (Web Share API with the file) and "Done, posted" (marks the target published, logged in Activity).
- [ ] **Step 2–4:** FAIL → implement (single-flight guard so overlapping ticks never double-publish: mark target `publishing` inside a transaction before calling out) → PASS. **Step 5:** Commit `feat: scheduler with catch-up and retries`.

### Task 9b: Team: people, roles, activity

**Files:**
- Create: `src/lib/users.ts`, `src/lib/activity.ts`, `scripts/add-admin.ts`, `src/app/api/team/route.ts`, `src/app/api/team/[id]/route.ts`, `src/app/api/invite/[code]/route.ts`
- Modify: `src/lib/db.ts` (migration 2), `src/lib/session.ts` + `src/app/api/login/route.ts` (per-user sessions), `src/lib/config.ts` (drop `PIN_HASH`), `src/lib/repo.ts` (who-columns, version check), `tests/config.test.ts`, `tests/auth.test.ts`
- Test: `tests/users.test.ts`

**Interfaces:**
- Migration 2: `users(id PK, name UNIQUE COLLATE NOCASE, role 'admin'|'editor'|'viewer', pin_hash NULL until invite accepted, status 'active'|'disabled', session_epoch INT, created_at, created_by)`; `invites(code_hash PK, user_id, expires_at, used_at)`; `activity(id PK, at, user_id, action, subject_type, subject_id, details_json)`; `posts` + `created_by, updated_by, approved_by, version INT DEFAULT 1`.
- `createUser(db, {name, role}, by): {user, inviteCode}` (24 h, single use, only the hash stored); `acceptInvite(db, code, pin)`; `login(db, name, pin): User | null`; `setRole`, `disableUser` (bumps `session_epoch`), `requireRole(user, min)`; refuses to remove, disable or demote the last active admin.
- Session token carries `userId.epoch.issuedAt`; middleware still only verifies the signature (edge), and `currentUser(req)` in route handlers checks the DB (active + epoch), so disabling signs out at once.
- `logActivity(db, userId, action, subject, details)`; called by every mutating route. `updatePost(db, id, patch, version, by)` throws `StaleVersionError(updatedByName)` when the version moved → API answers 409.
- `scripts/add-admin.ts` (used by `setup.ps1` and for recovery if every admin loses access): prompts for name + PIN, creates an active admin.
- Login rate limit is per name (5 per minute).

- [ ] **Step 1: Failing tests:** `invite sets pin once and expires after 24h`; `login by name and pin`; `disabled user's session is rejected`; `viewer cannot approve, editor cannot manage team`; `last admin cannot be removed or demoted`; `approve records approved_by and an activity row`; `stale version update is refused with editor name`.
- [ ] **Step 2–4:** FAIL → implement → PASS (update the config and auth tests for the removed `PIN_HASH`).
- [ ] **Step 5:** Commit `feat: team accounts, roles and activity log`.

### Task 10: Account connections (Settings)

**Files:**
- Create: `src/app/settings/page.tsx`, `src/app/api/connect/instagram/route.ts`, `.../instagram/callback/route.ts`, `src/app/api/connect/x/route.ts`, `.../x/callback/route.ts`, `src/app/api/connect/zernio/route.ts`
- Test: `tests/connect.test.ts`

**Interfaces:**
- OAuth redirect URIs use the private tailnet URL (`https://<pc>.<tailnet>.ts.net:7443/api/connect/<p>/callback`, from `.env` `PRIVATE_BASE_URL`). Instagram: Instagram Login with scopes `instagram_business_basic, instagram_business_content_publish, instagram_business_manage_comments, instagram_business_manage_messages`, exchanging for a long-lived token (refresh every 50 days, scheduled in Task 9's tick). X: OAuth 2.0 PKCE. Zernio: paste the API key, then `GET /v1/accounts` (id field is `_id`; also `platform`, `username`, `isActive`, `needsReconnection`) and save `{accountId}` as the account token for TikTok (and Snapchat once available). Key goes to `settings.zernio_api_key`; `.env ZERNIO_API_KEY` is the fallback (set on the PC 2026-11-30).
- `state` is signed with `SESSION_SECRET` and expires in 10 min.
- Only admins can connect, disconnect or paste keys; each change is logged in Activity. Service keys (Zernio, Anthropic, Slack webhook) are saved in `settings`, not `.env`, so a new admin can replace them from the UI.

- [ ] **Step 1: Failing tests:** `instagram callback rejects bad state`; `instagram callback stores long-lived token and handle`; `x callback stores access+refresh token`; `zernio key saved only when accounts call succeeds`.
- [ ] **Step 2–4:** FAIL → implement (Settings page lists 4 platforms with status chips: متصل / يحتاج إعادة ربط / غير متصل) → PASS. **Step 5:** Commit `feat: account connections`.

### Task 11: Today, Calendar and Composer UI

**Files:**
- Create: `src/app/page.tsx` (Today), `src/app/calendar/page.tsx`, `src/app/compose/page.tsx`, `src/app/api/posts/route.ts`, `src/app/api/posts/[id]/route.ts`, `src/app/api/render/route.ts`, `src/components/*`, `public/manifest.webmanifest`, `public/icons/*`
- Test: `tests/e2e/compose.spec.ts` (Playwright against `npm run dev` with an in-memory test DB and stub publishers via `TEST_MODE=1`)

**Interfaces:**
- Consumes: repo, `renderTemplate`, `findEvergreenIssues`, `currentUser`, `logActivity`.
- Team screens: Team (people list with role chips, add person → shows invite link + QR, disable, change role), Invite page (set your PIN), Activity (filterable log), Handoff checklist. Post cards show creator and approver. A 409 on save shows «عدّله <name>، حدّث الصفحة».
- Viewers see everything read-only (buttons hidden, not just disabled).
- Composer flow: choose kind and platforms (stories → instagram+snapchat only; X gets feed/video only) → choose template + fields, or upload a file → preview → caption → schedule date/time (Riyadh) → "اعتماد" (approve) disabled while evergreen issues exist (listed inline).
- TikTok (via Zernio) requires the user to see a preview and give consent before direct posting: the approve step must show the final preview and an explicit confirm. The adapter sends `content_preview_confirmed`/`express_consent_given` only because of this.
- Calendar: week view default and month view; drag a post to another day → `PATCH /api/posts/:id {scheduled_at}`. Today: today's posts with per-platform status, failed/missed cards with "انشر الآن" (publish now) and "إعادة ربط" (reconnect) actions, and connection health.

- [ ] **Step 1: Failing e2e:** `compose story from quiz template and schedule` (appears in calendar on the chosen day with IG+Snap chips); `approve disabled while text has a price` (typing «بـ119 ريال» shows the issue and disables approve); `missed post can be published now`.
- [ ] **Step 2–4:** FAIL → implement (Espresso tokens from the style guide, RTL, mobile-first; installable PWA) → PASS. **Step 5:** Commit `feat: today, calendar, composer`.

### Task 12: Windows setup and owner guide

**Files:**
- Create: `scripts/setup.ps1`, `scripts/uninstall.ps1`, `docs/SETUP.md`
- Test: `tests/tailscale-plan.test.ts`

**Interfaces:**
- Produces: `planTailscale(statusJson: unknown): { privatePort: 7443; funnelPort: 8443|10000; commands: string[] } | { error: string }` in `src/lib/tailscale-plan.ts` (pure; `setup.ps1` calls it via `npx tsx scripts/plan-tailscale.ts`). Picks 8443, or 10000 if 8443 is already in `tailscale serve status --json`; errors if both are taken or 7443 is used by something else. Commands only *add*: `tailscale serve --bg --https=7443 http://127.0.0.1:3100`, `tailscale serve --bg --https=<fp> --set-path=/media http://127.0.0.1:3100/media`, same for `/hooks`, `tailscale funnel --bg --https=<fp> on`. Never `reset`/`off` for ports it doesn't own.
- `setup.ps1`: checks Node 22 + Tailscale; `npm ci`; `npx playwright install chromium`; creates `.env` from prompts, then runs `scripts/add-admin.ts` for the first admin; `powercfg /change standby-timeout-ac 0`; registers Task Scheduler task "Dinasor Dashboard" (at startup, restart on failure); runs the Tailscale plan; prints both URLs. `uninstall.ps1` removes only the task and its own two ports.
- `docs/SETUP.md`: the one-time steps in order (Business accounts, Tailscale on phone, Meta app, X developer app, Zernio, run setup, connect in Settings, add to Home Screen). All outside accounts use the company email.
- `docs/HANDOFF.md` (Arabic + English): adding a teammate (dashboard invite + Tailscale invite), handing the whole thing to a new person (accounts to transfer, two-admins rule), and recovery when no admin can sign in (`npx tsx scripts/add-admin.ts` on the PC).

- [ ] **Step 1: Failing tests:** `uses 8443 when free`; `falls back to 10000 when 8443 is used by another project`; `errors when 8443 and 10000 both taken`; `never emits reset or off commands`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Manual check on the owner's PC** (documented in SETUP.md): after setup, `tailscale serve status` shows the old ports unchanged plus 7443 and the funnel port; phone opens the private URL; `curl https://<pc>.<tailnet>.ts.net:<fp>/settings` from outside the tailnet returns 401/404.
- [ ] **Step 6:** Commit `feat: windows setup with isolated tailscale ports`.

---
Later plans (separate documents once Phase 1 runs): Phase 2 inbox and AI replies; Phase 3 weekly AI plan, What's-new log and Higgsfield pipeline; Phase 4 reports, push notifications, backups and content-library import.
