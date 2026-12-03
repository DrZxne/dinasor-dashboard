// Account-level numbers straight from TikTok and Instagram (through Zernio): the views each account received per day,
// old posts included (what the apps call "post views"), and Instagram's unique reach for a period. These match the apps;
// adding up per-post numbers does not (it misses views old posts keep getting, and counts a person once per post).
import type { Db } from "./db";
import type { ZernioApi } from "./zernio-api";
import { zernioAccounts } from "./inbox";
import { riyadhDay } from "./i18n";

const DAY = 864e5;
export const dayAdd = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const span = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);

/** How far back to fill: TikTok keeps daily figures for at least a year; Instagram's account insights reach back 90 days. */
export const BACKFILL_DAYS = { tiktok: 365, instagram: 90 } as const;
/** Instagram gives views only as a range total, so each day is one call: cap them per run (Zernio free tier: 60 calls a minute). */
export const IG_DAYS_PER_RUN = 20;
/** Recent days the platforms may still revise (they settle within 48 h), refetched every run. */
const SETTLE = 3;
/** Instagram's unique reach is fetched per period and kept this long. */
const REACH_TTL_MS = 6 * 3600_000;

type Col = "views" | "reach" | "profile_views";
function put(db: Db, platform: string, col: Col, rows: { date: string; value: number }[], now: Date): number {
  const st = db.prepare(`INSERT INTO account_daily(day,platform,${col},updated_at) VALUES(?,?,?,?)
    ON CONFLICT(day,platform) DO UPDATE SET ${col}=excluded.${col}, updated_at=excluded.updated_at`);
  for (const r of rows) st.run(r.date.slice(0, 10), platform, Math.round(Number(r.value) || 0), now.toISOString());
  return rows.length;
}
const bounds = (db: Db, platform: string) =>
  db.prepare("SELECT MIN(day) first, MAX(day) last FROM account_daily WHERE platform=? AND views IS NOT NULL").get(platform) as { first: string | null; last: string | null };
function missing(r: { unavailableMetrics?: { metric: string; reason?: string }[] }, metric: string): string | null {
  const u = r.unavailableMetrics?.find((x) => x.metric === metric);
  return u ? `${metric} unavailable (${u.reason ?? "no reason given"})` : null;
}

async function syncTikTok(db: Db, z: ZernioApi, accountId: string, yesterday: string, now: Date): Promise<number> {
  const oldest = dayAdd(yesterday, -(BACKFILL_DAYS.tiktok - 1));
  const { first, last } = bounds(db, "tiktok");
  // Not filled yet (or only partly): from the oldest day. Otherwise the unsettled recent days, and any gap since the last run.
  let from = !first || !last || first > dayAdd(oldest, 1) ? oldest : dayAdd(last, -SETTLE);
  let n = 0;
  while (from <= yesterday) {
    const to = dayAdd(from, 88) < yesterday ? dayAdd(from, 88) : yesterday;
    const r = await z.accountInsights("tiktok", accountId, ["video_views", "profile_views"], from, to, "time_series");
    const err = missing(r, "video_views");
    if (err) throw new Error(err);
    n += put(db, "tiktok", "views", r.metrics?.video_views?.values ?? [], now);
    put(db, "tiktok", "profile_views", r.metrics?.profile_views?.values ?? [], now);
    from = dayAdd(to, 1);
  }
  return n;
}

async function syncInstagram(db: Db, z: ZernioApi, accountId: string, yesterday: string, now: Date): Promise<number> {
  const oldest = dayAdd(yesterday, -(BACKFILL_DAYS.instagram - 1));
  // People reached each day: one call covers the whole window.
  const r = await z.accountInsights("instagram", accountId, ["reach"], oldest, yesterday, "time_series");
  put(db, "instagram", "reach", r.metrics?.reach?.values ?? [], now);
  // Views: one call per day, newest first; recent days are refetched until they settle.
  const have = new Set((db.prepare("SELECT day FROM account_daily WHERE platform='instagram' AND views IS NOT NULL AND day>=?").all(oldest) as { day: string }[]).map((x) => x.day));
  const todo: string[] = [];
  for (let d = yesterday; d >= oldest && todo.length < IG_DAYS_PER_RUN; d = dayAdd(d, -1)) if (!have.has(d) || span(d, yesterday) < SETTLE) todo.push(d);
  let n = 0;
  for (const d of todo) {
    const x = await z.accountInsights("instagram", accountId, ["views"], d, d, "total_value");
    const err = missing(x, "views");
    if (err) throw new Error(err);
    n += put(db, "instagram", "views", [{ date: d, value: x.metrics?.views?.total ?? 0 }], now);
  }
  return n;
}

/** Fill and refresh the daily account figures. Runs with the hourly metrics job. */
export async function syncAccountDaily(db: Db, z: ZernioApi, now = new Date()): Promise<{ days: number; errors: string[] }> {
  const rep = { days: 0, errors: [] as string[] };
  const yesterday = dayAdd(riyadhDay(now), -1);
  for (const acc of zernioAccounts(db)) {
    try {
      if (acc.platform === "tiktok") rep.days += await syncTikTok(db, z, acc.accountId, yesterday, now);
      else if (acc.platform === "instagram") rep.days += await syncInstagram(db, z, acc.accountId, yesterday, now);
    } catch (e) { rep.errors.push(`${acc.platform}: ${(e as Error).message}`); }
  }
  return rep;
}

/** Views the account received from `fromDay` to `toDay` (inclusive). Null when our daily figures don't reach back to the start. */
export function accountViews(db: Db, platform: string, fromDay: string, toDay: string): { views: number; upTo: string } | null {
  const b = bounds(db, platform);
  if (!b.first || !b.last || b.first > dayAdd(fromDay, 1) || b.last < fromDay) return null;
  const s = db.prepare("SELECT COALESCE(SUM(views),0) v, MAX(day) upTo FROM account_daily WHERE platform=? AND views IS NOT NULL AND day>=? AND day<=?").get(platform, fromDay, toDay) as { v: number; upTo: string | null };
  return s.upTo ? { views: s.v, upTo: s.upTo } : null;
}

/** The days a period covers for account figures: today has no figures yet, so it ends yesterday at the latest. */
export function reachWindow(fromDay: string, toDay: string, now = new Date()): { from: string; to: string } | null {
  const yesterday = dayAdd(riyadhDay(now), -1);
  const to = toDay < yesterday ? toDay : yesterday;
  // Instagram answers up to 90 days at a time.
  if (fromDay > to || span(fromDay, to) > 89) return null;
  return { from: fromDay, to };
}

/** Instagram people reached in a period, from the cache only (pages that must not wait on the network). */
export function cachedReach(db: Db, fromDay: string, toDay: string, now = new Date()): number | null {
  const w = reachWindow(fromDay, toDay, now);
  if (!w) return null;
  const r = db.prepare("SELECT reach FROM reach_cache WHERE platform='instagram' AND from_day=? AND to_day=?").get(w.from, w.to) as { reach: number } | undefined;
  return r?.reach ?? null;
}

/** Instagram people reached in a period (unique accounts, as Instagram counts them). Cached for 6 hours; falls back to an older value. */
export async function periodReach(db: Db, z: ZernioApi | null, fromDay: string, toDay: string, now = new Date()): Promise<number | null> {
  const w = reachWindow(fromDay, toDay, now);
  const ig = zernioAccounts(db).find((a) => a.platform === "instagram");
  if (!w || !ig) return null;
  const row = db.prepare("SELECT reach, fetched_at FROM reach_cache WHERE platform='instagram' AND from_day=? AND to_day=?").get(w.from, w.to) as { reach: number; fetched_at: string } | undefined;
  if (row && now.getTime() - Date.parse(row.fetched_at) < REACH_TTL_MS) return row.reach;
  if (!z) return row?.reach ?? null;
  try {
    const r = await Promise.race([
      z.accountInsights("instagram", ig.accountId, ["reach"], w.from, w.to, "total_value"),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 6000)),
    ]);
    const reach = r.metrics?.reach?.total;
    if (typeof reach !== "number") return row?.reach ?? null;
    db.prepare("INSERT INTO reach_cache(platform,from_day,to_day,reach,fetched_at) VALUES('instagram',?,?,?,?) ON CONFLICT(platform,from_day,to_day) DO UPDATE SET reach=excluded.reach, fetched_at=excluded.fetched_at")
      .run(w.from, w.to, reach, now.toISOString());
    return reach;
  } catch {
    return row?.reach ?? null;
  }
}

/** The day range a "last N days" period covers (Riyadh days, inclusive). Matches periodStats. */
export const periodDays = (days: number, now = new Date()) => ({ from: riyadhDay(new Date(now.getTime() - days * DAY + 1)), to: riyadhDay(now) });

/** Keep the usual periods' reach fresh so pages show it without waiting. */
export async function warmReach(db: Db, z: ZernioApi, now = new Date()): Promise<void> {
  for (const d of [7, 30, 90]) { const p = periodDays(d, now); await periodReach(db, z, p.from, p.to, now); }
}
