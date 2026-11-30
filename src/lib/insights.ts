// Followers and engagement (Zernio analytics), the content library, and the weekly report.
import type { Db } from "./db";
import type { Ai } from "./ai";
import type { ZernioApi, ZAnalyticsPost } from "./zernio-api";
import { getSetting, setSetting, type Platform } from "./repo";
import { zernioAccounts } from "./inbox";
import { postSlack } from "./notify";

export type Totals = { followers: number; views: number; likes: number; comments: number; shares: number };
export type PlatformRow = Totals & { platform: Platform; day: string };
const ZERO: Totals = { followers: 0, views: 0, likes: 0, comments: 0, shares: 0 };
const add = (a: Totals, b: Partial<Totals>): Totals => ({ followers: a.followers + (b.followers ?? 0), views: a.views + (b.views ?? 0), likes: a.likes + (b.likes ?? 0), comments: a.comments + (b.comments ?? 0), shares: a.shares + (b.shares ?? 0) });
const day = (d: Date) => d.toISOString().slice(0, 10);

function upsertLibrary(db: Db, posts: ZAnalyticsPost[], now: Date) {
  const st = db.prepare(`INSERT INTO library(remote_id,platform,published_at,caption,permalink,views,likes,comments,shares,saves,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(remote_id) DO UPDATE SET views=excluded.views, likes=excluded.likes, comments=excluded.comments, shares=excluded.shares, saves=excluded.saves, updated_at=excluded.updated_at, caption=excluded.caption`);
  for (const p of posts) {
    const a = p.analytics ?? {};
    st.run(p._id, p.platform, p.publishedAt ?? null, p.content ?? "", p.platformPostUrl ?? null, a.views ?? a.impressions ?? 0, a.likes ?? 0, a.comments ?? 0, a.shares ?? 0, a.saves ?? 0, now.toISOString());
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
  const stats = JSON.stringify({ totals: o.total, previousWeek: o.previous, perPlatform: o.rows, topPosts: o.top, publishedThisWeek: published, repliesSent: replies });
  let text: string;
  if (ai) {
    const r = await ai.weeklyReport({ weekStart, stats });
    text = [`*${r.headline}*`, "", "*What went well*", ...r.went_well.map((x) => `• ${x}`), "", "*What didn't*", ...r.didnt.map((x) => `• ${x}`),
      "", "*Next week*", ...r.suggestions.map((x) => `• ${x}`)].join("\n");
  } else {
    const t = o.total;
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
