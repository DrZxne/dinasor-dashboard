// Sprout-style reports, computed from the content library, daily metric snapshots and the inbox.
import type { Db } from "./db";
import type { Platform } from "./repo";

const DAY = 864e5;
const RIYADH = 3 * 3600e3; // Saudi Arabia has no daylight saving.
export const riyadhDayOf = (iso: string) => new Date(Date.parse(iso) + RIYADH).toISOString().slice(0, 10);
const dayList = (days: number, now: Date) => Array.from({ length: days }, (_, i) => riyadhDayOf(new Date(now.getTime() - (days - 1 - i) * DAY).toISOString()));
const ORDER: Platform[] = ["instagram", "tiktok", "x", "snapchat"];
const platformsIn = (db: Db) => ((db.prepare("SELECT DISTINCT platform FROM library UNION SELECT DISTINCT platform FROM metrics_daily").all() as { platform: Platform }[])
  .map((r) => r.platform).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)));

export type Series = { key: string; label?: string; values: number[] };
export type Trend = { days: string[]; series: Series[] };
export type LibMetric = "views" | "engagements" | "likes" | "comments" | "shares" | "posts";
const metricSql: Record<LibMetric, string> = {
  views: "COALESCE(SUM(views),0)", likes: "COALESCE(SUM(likes),0)", comments: "COALESCE(SUM(comments),0)", shares: "COALESCE(SUM(shares),0)",
  engagements: "COALESCE(SUM(likes+comments+shares+COALESCE(saves,0)),0)", posts: "COUNT(*)",
};

/** Per platform, per day: the metric for posts published that day (Riyadh days). Long ranges are bucketed by week. */
export function publishTrend(db: Db, days: number, metric: LibMetric, now = new Date()): Trend {
  const list = dayList(days, now);
  const bucket = days > 90 ? 7 : 1;
  const from = new Date(now.getTime() - days * DAY).toISOString();
  const rows = db.prepare(`SELECT platform, published_at p, ${metricSql[metric]} v FROM library WHERE published_at>=? GROUP BY platform, published_at`).all(from) as { platform: Platform; p: string; v: number }[];
  const idx = new Map(list.map((d, i) => [d, i]));
  const series = platformsIn(db).map((pl) => {
    const vals = new Array(list.length).fill(0) as number[];
    for (const r of rows) if (r.platform === pl) { const i = idx.get(riyadhDayOf(r.p)); if (i !== undefined) vals[i] += r.v; }
    return { key: pl, values: vals };
  });
  return bucket === 1 ? { days: list, series } : rebucket({ days: list, series }, bucket, "sum");
}

/** Followers per platform per day from the daily snapshots, carried forward over gaps. */
export function followerTrend(db: Db, days: number, now = new Date()): Trend {
  const list = dayList(days, now);
  const rows = db.prepare("SELECT day, platform, followers FROM metrics_daily WHERE day>=? ORDER BY day").all(list[0]) as { day: string; platform: Platform; followers: number }[];
  const before = db.prepare("SELECT followers FROM metrics_daily WHERE platform=? AND day<? ORDER BY day DESC LIMIT 1");
  const series = platformsIn(db).filter((p) => p !== "x" || rows.some((r) => r.platform === p)).map((pl) => {
    let last = (before.get(pl, list[0]) as { followers: number } | undefined)?.followers ?? NaN;
    const by = new Map(rows.filter((r) => r.platform === pl).map((r) => [r.day, r.followers]));
    return { key: pl, values: list.map((d) => (last = by.get(d) ?? last)) };
  });
  return days > 90 ? rebucket({ days: list, series }, 7, "last") : { days: list, series };
}

function rebucket(t: Trend, n: number, how: "sum" | "last"): Trend {
  const days: string[] = [];
  for (let i = 0; i < t.days.length; i += n) days.push(t.days[i]);
  return { days, series: t.series.map((s) => ({ ...s, values: days.map((_, b) => {
    const chunk = s.values.slice(b * n, b * n + n);
    return how === "sum" ? chunk.reduce((a, v) => a + v, 0) : chunk.filter((v) => !Number.isNaN(v)).at(-1) ?? NaN;
  }) })) };
}

export type PostRow = { id: string; platform: Platform; caption: string; permalink: string | null; thumbnail: string | null; mediaType: string | null; publishedAt: string | null;
  views: number; likes: number; comments: number; shares: number; saves: number; engagements: number; rate: number; campaign: string | null; tags: { format?: string; topic?: string } | null };
export type PostSort = "date" | "views" | "engagements" | "rate" | "likes" | "comments" | "shares";
const SORT: Record<PostSort, string> = { date: "published_at", views: "views", engagements: "engagements", rate: "rate", likes: "likes", comments: "comments", shares: "shares" };

/** Post performance table (Sprout's Post Performance report). */
export function postTable(db: Db, days: number, sort: PostSort = "date", net?: Platform, now = new Date()): PostRow[] {
  const from = new Date(now.getTime() - days * DAY).toISOString();
  const rows = db.prepare(`SELECT l.remote_id id, l.platform, l.caption, l.permalink, l.thumbnail, l.media_type mediaType, l.published_at publishedAt,
      COALESCE(l.views,0) views, COALESCE(l.likes,0) likes, COALESCE(l.comments,0) comments, COALESCE(l.shares,0) shares, COALESCE(l.saves,0) saves,
      COALESCE(l.likes,0)+COALESCE(l.comments,0)+COALESCE(l.shares,0)+COALESCE(l.saves,0) engagements,
      CASE WHEN COALESCE(l.views,0)>0 THEN (COALESCE(l.likes,0)+COALESCE(l.comments,0)+COALESCE(l.shares,0)+COALESCE(l.saves,0))*1.0/l.views ELSE 0 END rate,
      c.name campaign, l.tags
    FROM library l LEFT JOIN campaigns c ON c.id = COALESCE(l.campaign_id, (SELECT p.campaign_id FROM post_targets t JOIN posts p ON p.id=t.post_id WHERE t.remote_id=l.remote_id LIMIT 1))
    WHERE l.published_at>=? ${net ? "AND l.platform=?" : ""} ORDER BY ${SORT[sort] ?? "published_at"} DESC LIMIT 500`).all(...(net ? [from, net] : [from])) as (Omit<PostRow, "tags"> & { tags: string | null })[];
  return rows.map((r) => ({ ...r, tags: r.tags ? (JSON.parse(r.tags) as PostRow["tags"]) : null }));
}

export type Heat = { cells: { dow: number; block: number; posts: number; rate: number; views: number }[]; best: { dow: number; hour: number; rate: number; posts: number }[]; posts: number };
/** Best times to post (Sprout's Optimal Send Times), from this account's own history:
 *  average engagement rate per weekday x 3-hour block (Riyadh time). Slots need 2+ posts to be recommended. */
export function bestTimes(db: Db, net?: Platform, now = new Date(), lookbackDays = 120): Heat {
  const from = new Date(now.getTime() - lookbackDays * DAY).toISOString();
  const rows = db.prepare(`SELECT published_at p, COALESCE(views,0) v, COALESCE(likes,0)+COALESCE(comments,0)+COALESCE(shares,0)+COALESCE(saves,0) e FROM library
    WHERE published_at>=? ${net ? "AND platform=?" : ""}`).all(...(net ? [from, net] : [from])) as { p: string; v: number; e: number }[];
  const cells = Array.from({ length: 7 * 8 }, (_, i) => ({ dow: Math.floor(i / 8), block: i % 8, posts: 0, rate: 0, views: 0, sumRate: 0 }));
  for (const r of rows) {
    const d = new Date(Date.parse(r.p) + RIYADH);
    const c = cells[d.getUTCDay() * 8 + Math.floor(d.getUTCHours() / 3)];
    c.posts++; c.views += r.v; c.sumRate += r.v ? r.e / r.v : 0;
  }
  const out = cells.map(({ sumRate, ...c }) => ({ ...c, rate: c.posts ? sumRate / c.posts : 0, views: c.posts ? Math.round(c.views / c.posts) : 0 }));
  const best = out.filter((c) => c.posts >= 2).sort((a, b) => b.rate - a.rate).slice(0, 3).map((c) => ({ dow: c.dow, hour: c.block * 3 + 1, rate: c.rate, posts: c.posts }));
  return { cells: out, best, posts: rows.length };
}

/** Inbox and team report: volume, response rate and time, and who did what. */
export function inboxReport(db: Db, days: number, now = new Date()) {
  const from = new Date(now.getTime() - days * DAY).toISOString();
  const rows = db.prepare(`SELECT i.platform, i.kind, i.status, i.created_at c, i.replied_at r, i.replied_by uid, u.name FROM inbox i LEFT JOIN users u ON u.id=i.replied_by WHERE i.created_at>=?`).all(from) as
    { platform: Platform; kind: string; status: string; c: string; r: string | null; uid: string | null; name: string | null }[];
  const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const mins = (r: (typeof rows)[number]) => (r.r ? Math.max(0, (Date.parse(r.r) - Date.parse(r.c)) / 60000) : null);
  const replied = rows.filter((r) => r.status === "sent" || r.status === "auto_sent");
  const people = new Map<string, { name: string; replies: number; completed: number; times: number[] }>();
  for (const r of rows) {
    if (!r.uid || !r.name) continue;
    const p = people.get(r.uid) ?? { name: r.name, replies: 0, completed: 0, times: [] };
    if (r.status === "sent") { p.replies++; const m = mins(r); if (m !== null) p.times.push(m); }
    if (r.status === "dismissed") p.completed++;
    people.set(r.uid, p);
  }
  const list = dayList(Math.min(days, 90), now);
  const idx = new Map(list.map((d, i) => [d, i]));
  const received = new Array(list.length).fill(0) as number[], answered = new Array(list.length).fill(0) as number[];
  for (const r of rows) { const i = idx.get(riyadhDayOf(r.c)); if (i !== undefined) { received[i]++; if (r.status === "sent" || r.status === "auto_sent") answered[i]++; } }
  return {
    received: rows.length, replied: replied.length, auto: rows.filter((r) => r.status === "auto_sent").length, completed: rows.filter((r) => r.status === "dismissed").length,
    open: rows.filter((r) => ["new", "drafted", "needs_owner", "failed"].includes(r.status)).length,
    rate: rows.length ? (replied.length + rows.filter((r) => r.status === "dismissed").length) / rows.length : 0,
    medianMinutes: median(replied.map(mins).filter((m): m is number => m !== null)),
    byPlatform: (["instagram", "tiktok"] as Platform[]).map((p) => ({ platform: p, comments: rows.filter((r) => r.platform === p && r.kind === "comment").length, dms: rows.filter((r) => r.platform === p && r.kind === "dm").length })),
    people: [...people.values()].map((p) => ({ name: p.name, replies: p.replies, completed: p.completed, medianMinutes: median(p.times) })).sort((a, b) => b.replies + b.completed - (a.replies + a.completed)),
    trend: { days: list, series: [{ key: "received", values: received }, { key: "answered", values: answered }] } as Trend,
  };
}

/** Performance by AI tag (format / topic) and by campaign: Sprout's Tag report. */
export function tagReport(db: Db, days: number, now = new Date()) {
  const rows = postTable(db, days, "date", undefined, now);
  const group = (key: (r: PostRow) => string | null | undefined) => {
    const m = new Map<string, { name: string; posts: number; views: number; engagements: number }>();
    for (const r of rows) {
      const k = key(r); if (!k) continue;
      const g = m.get(k) ?? { name: k, posts: 0, views: 0, engagements: 0 };
      g.posts++; g.views += r.views; g.engagements += r.engagements; m.set(k, g);
    }
    return [...m.values()].map((g) => ({ ...g, avgViews: Math.round(g.views / g.posts), rate: g.views ? g.engagements / g.views : 0 })).sort((a, b) => b.avgViews - a.avgViews);
  };
  return { format: group((r) => r.tags?.format), topic: group((r) => r.tags?.topic), campaign: group((r) => r.campaign), mediaType: group((r) => r.mediaType?.toLowerCase()), tagged: rows.filter((r) => r.tags).length, total: rows.length };
}

/** Spreadsheet-safe CSV (formula injection guarded, UTF-8 BOM so Excel shows Arabic). */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "﻿";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+\-@]/.test(s) && typeof v === "string") s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
}
