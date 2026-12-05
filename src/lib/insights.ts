// Followers and engagement (Zernio analytics), the content library, and the weekly report.
import type { Db } from "./db";
import type { Ai } from "./ai";
import type { ZernioApi, ZAnalyticsPost } from "./zernio-api";
import { getSetting, setSetting, type Platform } from "./repo";
import { zernioAccounts } from "./inbox";
import { postSlack } from "./notify";
import { accountViews, dayAdd } from "./account-daily";
import { riyadhDay } from "./i18n";

export type Totals = { followers: number; views: number; likes: number; comments: number; shares: number };
export type PlatformRow = Totals & { platform: Platform; day: string };
const ZERO: Totals = { followers: 0, views: 0, likes: 0, comments: 0, shares: 0 };
const add = (a: Totals, b: Partial<Totals>): Totals => ({ followers: a.followers + (b.followers ?? 0), views: a.views + (b.views ?? 0), likes: a.likes + (b.likes ?? 0), comments: a.comments + (b.comments ?? 0), shares: a.shares + (b.shares ?? 0) });
const day = (d: Date) => d.toISOString().slice(0, 10);

function upsertLibrary(db: Db, posts: ZAnalyticsPost[], now: Date) {
  const st = db.prepare(`INSERT INTO library(remote_id,platform,published_at,caption,permalink,views,likes,comments,shares,saves,updated_at,thumbnail,media_type) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(remote_id) DO UPDATE SET views=excluded.views, likes=excluded.likes, comments=excluded.comments, shares=excluded.shares, saves=excluded.saves, updated_at=excluded.updated_at, caption=excluded.caption, thumbnail=excluded.thumbnail, media_type=excluded.media_type`);
  for (const p of posts) {
    const a = p.analytics ?? {};
    st.run(p._id, p.platform, p.publishedAt ?? null, p.content ?? "", p.platformPostUrl ?? null, a.views ?? a.impressions ?? 0, a.likes ?? 0, a.comments ?? 0, a.shares ?? 0, a.saves ?? 0, now.toISOString(), p.thumbnailUrl ?? null, p.mediaType ?? null);
  }
}

/** Pull every post since `from` into the library (paged). Used at first connect and daily. */
export async function importLibrary(db: Db, z: ZernioApi, from: string, now = new Date()): Promise<number> {
  let n = 0;
  for (const acc of zernioAccounts(db)) {
    for (let page = 1; page <= 20; page++) {
      const r = await z.analytics(acc.accountId, from, day(now), page);
      const posts = (r.posts ?? []).map((p) => ({ ...p, platform: p.platform ?? acc.platform }));
      upsertLibrary(db, posts, now); n += posts.length;
      if (!r.pagination || page * r.pagination.limit >= r.pagination.total || posts.length === 0) break;
    }
  }
  return n;
}

/** Today's snapshot per platform: followers now, plus views/likes/comments/shares of posts from the last 7 days. */
export async function snapshotMetrics(db: Db, z: ZernioApi, now = new Date()): Promise<PlatformRow[]> {
  const accs = zernioAccounts(db);
  if (!accs.length) return [];
  const followers = await z.followers(accs.map((a) => a.accountId));
  await importLibrary(db, z, day(new Date(now.getTime() - 30 * 864e5)), now);
  const since = new Date(now.getTime() - 7 * 864e5).toISOString();
  const rows: PlatformRow[] = accs.map((a) => {
    const s = db.prepare("SELECT COALESCE(SUM(views),0) views, COALESCE(SUM(likes),0) likes, COALESCE(SUM(comments),0) comments, COALESCE(SUM(shares),0) shares FROM library WHERE platform=? AND published_at>=?").get(a.platform, since) as Totals;
    return { platform: a.platform, day: day(now), followers: followers.find((f) => f._id === a.accountId)?.currentFollowers ?? 0, views: s.views, likes: s.likes, comments: s.comments, shares: s.shares };
  });
  const st = db.prepare("INSERT INTO metrics_daily(day,platform,followers,views,likes,comments,shares) VALUES(?,?,?,?,?,?,?) ON CONFLICT(day,platform) DO UPDATE SET followers=excluded.followers, views=excluded.views, likes=excluded.likes, comments=excluded.comments, shares=excluded.shares");
  for (const r of rows) st.run(r.day, r.platform, r.followers, r.views, r.likes, r.comments, r.shares);
  // Lifetime totals (all posts we know) per day: the difference between two days is what the account gained in between.
  const life = db.prepare("UPDATE metrics_daily SET total_views=(SELECT COALESCE(SUM(views),0) FROM library WHERE platform=?), total_posts=(SELECT COUNT(*) FROM library WHERE platform=?) WHERE day=? AND platform=?");
  for (const r of rows) life.run(r.platform, r.platform, r.day, r.platform);
  return rows;
}

export type Overview = { day: string | null; rows: PlatformRow[]; total: Totals; previous: Totals | null; top: { id: string; platform: string; caption: string; permalink: string | null; views: number; likes: number; publishedAt: string | null }[]; trend: { day: string; followers: number }[] };

/** Latest snapshot vs the one 7 days earlier, top posts of the last 7 days, and a 30-day follower trend. */
export function overview(db: Db, now = new Date()): Overview {
  const latest = (db.prepare("SELECT MAX(day) d FROM metrics_daily").get() as { d: string | null }).d;
  const rowsAt = (d: string) => db.prepare("SELECT * FROM metrics_daily WHERE day=?").all(d) as PlatformRow[];
  const rows = latest ? rowsAt(latest) : [];
  const prevDay = latest ? (db.prepare("SELECT MAX(day) d FROM metrics_daily WHERE day<=?").get(day(new Date(Date.parse(latest) - 7 * 864e5))) as { d: string | null }).d : null;
  const sum = (rs: PlatformRow[]) => rs.reduce((t, r) => add(t, r), { ...ZERO });
  const since = new Date(now.getTime() - 7 * 864e5).toISOString();
  const top = db.prepare("SELECT remote_id id, platform, caption, permalink, views, likes, published_at publishedAt FROM library WHERE published_at>=? ORDER BY views DESC LIMIT 5").all(since) as Overview["top"];
  const trend = db.prepare("SELECT day, SUM(followers) followers FROM metrics_daily WHERE day>=? GROUP BY day ORDER BY day").all(day(new Date(now.getTime() - 30 * 864e5))) as Overview["trend"];
  return { day: latest, rows, total: sum(rows), previous: prevDay ? sum(rowsAt(prevDay)) : null, top, trend };
}

/** Tag untagged library posts and refresh the "what works" summary the weekly plan reads. */
export async function tagLibrary(db: Db, ai: Ai): Promise<number> {
  const posts = db.prepare("SELECT remote_id id, platform, caption, views, likes, comments, shares FROM library WHERE tags IS NULL ORDER BY published_at DESC LIMIT 60").all() as { id: string; platform: string; caption: string; views: number; likes: number; comments: number; shares: number }[];
  if (!posts.length) return 0;
  const r = await ai.tagLibrary(posts);
  const st = db.prepare("UPDATE library SET tags=? WHERE remote_id=?");
  for (const p of r.posts) st.run(JSON.stringify({ format: p.format, hook: p.hook, topic: p.topic, cafe: p.cafe }), p.id);
  if (r.what_works) setSetting(db, "what_works", r.what_works);
  return r.posts.length;
}

/** Weekly report: numbers + Claude's read, saved and sent to Slack when a webhook is set. */
export async function weeklyReport(db: Db, ai: Ai | null, weekStart: string, now = new Date()): Promise<string> {
  const o = overview(db, now);
  const published = (db.prepare("SELECT COUNT(*) n FROM post_targets t JOIN posts p ON p.id=t.post_id WHERE t.status='published' AND p.scheduled_at>=?").get(new Date(now.getTime() - 7 * 864e5).toISOString()) as { n: number }).n;
  const replies = (db.prepare("SELECT COUNT(*) n FROM inbox WHERE status IN ('sent','auto_sent') AND replied_at>=?").get(new Date(now.getTime() - 7 * 864e5).toISOString()) as { n: number }).n;
  // Views: everything the accounts received this week (their own figures), not only views on this week's posts.
  const w = periodStats(db, 7, now);
  const totals = { ...o.total, views: w.total.views };
  const previousWeek = o.previous ? { ...o.previous, views: w.previous?.views || null } : null;
  const perPlatform = o.rows.map((r) => ({ ...r, views: w.platforms.find((x) => x.platform === r.platform)?.views ?? r.views }));
  const stats = JSON.stringify({ totals, previousWeek, perPlatform, topPosts: o.top, publishedThisWeek: published, repliesSent: replies });
  let text: string;
  if (ai) {
    const r = await ai.weeklyReport({ weekStart, stats });
    text = [`*${r.headline}*`, "", "*What went well*", ...r.went_well.map((x) => `• ${x}`), "", "*What didn't*", ...r.didnt.map((x) => `• ${x}`),
      "", "*Next week*", ...r.suggestions.map((x) => `• ${x}`)].join("\n");
  } else {
    const t = totals;
    text = `*Dinasor week of ${weekStart}*\nFollowers ${t.followers} · views ${t.views} · likes ${t.likes} · comments ${t.comments} · shares ${t.shares}\nPublished ${published} · replies ${replies}`;
  }
  db.prepare("INSERT INTO reports(week_start,created_at,body) VALUES(?,?,?)").run(weekStart, now.toISOString(), text);
  const hook = getSetting(db, "slack_webhook");
  if (hook) await postSlack(hook, text).catch(() => {});
  return text;
}

export function latestReport(db: Db): { weekStart: string; body: string; createdAt: string } | null {
  return (db.prepare("SELECT week_start weekStart, body, created_at createdAt FROM reports ORDER BY id DESC LIMIT 1").get() as { weekStart: string; body: string; createdAt: string } | undefined) ?? null;
}

export type Period = number;
export type AllTime = { posts: number; views: number; likes: number; comments: number; shares: number; since: string | null };
export type PeriodStats = {
  days: Period; from: string;
  /** views: what the account received in the period, old posts included (TikTok/Instagram's own figure) when we have it,
   *  else the views of posts published in the period (viewsFrom says which). postViews: always the latter. */
  platforms: (Totals & { platform: Platform; posts: number; followersChange: number | null; postViews: number; viewsFrom: "account" | "posts" })[];
  total: Totals & { posts: number; followersChange: number | null; postViews: number };
  /** Last day the account figures cover (the platforms run a day or two behind). */
  viewsUpTo: string | null;
  previous: Totals | null;
  /** The period before, per platform (null when that platform had fewer than 3 posts in it; views 0 when they can't be compared). */
  previousBy: Record<string, Totals | null>;
  top: { id: string; platform: string; caption: string; permalink: string | null; thumbnail: string | null; mediaType: string | null; views: number; likes: number; comments: number; shares: number; publishedAt: string | null }[];
  updated: string | null;
  /** Every post we have (up to a year back), per platform and in total: the account's lifetime numbers. */
  allTime: Record<string, AllTime> & { total: AllTime };
};

/** The last `days`: views the accounts received (account figures), likes/comments/shares of posts published in it,
 *  the period before it (for change), followers now and their change. */
export function periodStats(db: Db, days: Period, now = new Date()): PeriodStats {
  const from = new Date(now.getTime() - days * 864e5).toISOString();
  const prevFrom = new Date(now.getTime() - 2 * days * 864e5).toISOString();
  const latest = (db.prepare("SELECT MAX(day) d FROM metrics_daily").get() as { d: string | null }).d;
  const plats = (db.prepare("SELECT DISTINCT platform FROM library UNION SELECT DISTINCT platform FROM metrics_daily").all() as { platform: Platform }[]).map((r) => r.platform);
  const sumQ = db.prepare("SELECT COUNT(*) posts, COALESCE(SUM(views),0) views, COALESCE(SUM(likes),0) likes, COALESCE(SUM(comments),0) comments, COALESCE(SUM(shares),0) shares FROM library WHERE platform=? AND published_at>=? AND published_at<?");
  const fol = (p: Platform, d: string | null) => (d ? ((db.prepare("SELECT followers FROM metrics_daily WHERE platform=? AND day<=? ORDER BY day DESC LIMIT 1").get(p, d) as { followers: number } | undefined)?.followers ?? null) : null);
  const firstDay = (db.prepare("SELECT MIN(day) d FROM metrics_daily").get() as { d: string | null }).d;
  const order: Platform[] = ["instagram", "tiktok", "x", "snapchat"];
  // Account figures come per day: the period is whole Riyadh days, today included (it has no figures until tomorrow).
  const dayAfter = (iso: string) => riyadhDay(new Date(Date.parse(iso) + 1)); // a custom range starts 1 ms before its first day
  const fromDay = dayAfter(from), toDay = riyadhDay(now);
  let upTo: string | null = null;
  // Days of the period the platform has reported so far (it runs a day or two behind): the comparison uses as many days before it.
  const coveredBy = new Map<string, number>();
  const platforms = plats.sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((p) => {
    const s = sumQ.get(p, from, now.toISOString()) as Totals & { posts: number };
    const acct = accountViews(db, p, fromDay, toDay);
    if (acct && (!upTo || acct.upTo < upTo)) upTo = acct.upTo;
    if (acct) coveredBy.set(p, Math.round((Date.parse(`${acct.upTo}T12:00:00Z`) - Date.parse(`${fromDay}T12:00:00Z`)) / 864e5) + 1);
    const nowF = fol(p, latest) ?? 0;
    const thenDay = from.slice(0, 10);
    const thenF = firstDay && firstDay <= thenDay ? fol(p, thenDay) : null;
    return { platform: p, posts: s.posts, followers: nowF, views: acct ? acct.views : s.views, postViews: s.views, viewsFrom: acct ? "account" as const : "posts" as const,
      likes: s.likes, comments: s.comments, shares: s.shares, followersChange: thenF === null ? null : nowF - thenF };
  });
  let total: PeriodStats["total"] = { ...ZERO, posts: 0, postViews: 0, followersChange: platforms.length ? 0 : null };
  for (const r of platforms) total = { ...add(total, r), posts: total.posts + r.posts, postViews: total.postViews + r.postViews, followersChange: total.followersChange === null || r.followersChange === null ? null : total.followersChange + r.followersChange };
  // The period before, counted the same way per platform; views can't be compared when the account figures don't reach back that far.
  let comparable = true;
  const prevRows = platforms.map((r) => {
    const s = sumQ.get(r.platform, prevFrom, from) as Totals & { posts: number };
    if (r.viewsFrom === "posts") return s;
    // Same number of days as the current period has figures for, right before it: a late report must not read as a drop.
    const n = coveredBy.get(r.platform)!; // set for every platform whose views come from account figures
    const a = accountViews(db, r.platform, dayAdd(fromDay, -n), dayAdd(fromDay, -1));
    if (!a) comparable = false;
    return { ...s, views: a?.views ?? 0 };
  });
  const prevPosts = prevRows.reduce((n, r) => n + r.posts, 0);
  // Comparing with a period that had almost nothing (e.g. before the account started) gives silly percentages: skip it.
  const previous = prevPosts >= 3 ? prevRows.reduce((t, r) => add(t, r), { ...ZERO }) : null;
  if (previous && !comparable) previous.views = 0;
  const previousBy = Object.fromEntries(platforms.map((r, i) => {
    const pr = prevRows[i];
    return [r.platform, pr.posts >= 3 ? { followers: 0, views: pr.views, likes: pr.likes, comments: pr.comments, shares: pr.shares } : null];
  })) as Record<string, Totals | null>;
  const top = db.prepare(`SELECT remote_id id, platform, caption, permalink, thumbnail, media_type mediaType, views, likes, comments, shares, published_at publishedAt
    FROM library WHERE published_at>=? ORDER BY views DESC LIMIT 8`).all(from) as PeriodStats["top"];
  const life = db.prepare("SELECT platform, COUNT(*) posts, COALESCE(SUM(views),0) views, COALESCE(SUM(likes),0) likes, COALESCE(SUM(comments),0) comments, COALESCE(SUM(shares),0) shares, MIN(published_at) since FROM library GROUP BY platform").all() as (AllTime & { platform: string })[];
  const allTime = Object.fromEntries(life.map((r) => [r.platform, r])) as unknown as PeriodStats["allTime"];
  allTime.total = life.reduce((t, r) => ({ posts: t.posts + r.posts, views: t.views + r.views, likes: t.likes + r.likes, comments: t.comments + r.comments, shares: t.shares + r.shares, since: !t.since || (r.since && r.since < t.since) ? r.since : t.since }),
    { posts: 0, views: 0, likes: 0, comments: 0, shares: 0, since: null as string | null });
  return { days, from, platforms, total, previous, previousBy, top, updated: latest, allTime, viewsUpTo: upTo };
}
