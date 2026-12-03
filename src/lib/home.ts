// Data for the home (Today) page: accounts at a glance, this week vs last week, what's next.
import type { Db } from "./db";
import { periodStats, type PeriodStats } from "./insights";
import { bestTimes } from "./reports";
import { listPostsBetween, type Platform, type Post } from "./repo";
import { activeFacts, type Fact } from "./facts";
import { listTasks, type Task } from "./tasks";
import { riyadhDay } from "./i18n";
import { cachedReach, periodDays } from "./account-daily";

/** views: what the account received this week (old posts included); reach: Instagram's people reached this week (from the cache). */
export type AccountCard = { platform: Platform; followers: number; change: number | null; since: string | null; views: number; posts: number; allViews: number; reach: number | null };
export type Slot = { day: string; time: string; iso: string };
export type Home = {
  accounts: AccountCard[]; total: { followers: number; change: number | null; since: string | null; views: number; posts: number; allViews: number };
  week: PeriodStats; upcoming: Post[]; best: Slot[]; facts: Fact[]; tasks: Task[]; updated: string | null;
};

/** Next date each of the account's best weekday/hour slots comes round (Riyadh time). */
export function nextBestSlots(db: Db, now = new Date(), limit = 3): Slot[] {
  const today = riyadhDay(now);
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  const hourNow = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", hour12: false }).format(now));
  return bestTimes(db, undefined, now).best.map((b) => {
    let add = (b.dow - dow + 7) % 7;
    if (add === 0 && b.hour <= hourNow) add = 7;
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + add);
    const day = d.toISOString().slice(0, 10), time = `${String(b.hour).padStart(2, "0")}:00`;
    return { day, time, iso: new Date(`${day}T${time}:00+03:00`).toISOString() };
  }).sort((a, b) => a.iso.localeCompare(b.iso)).slice(0, limit);
}

export function home(db: Db, me: string, now = new Date()): Home {
  const week = periodStats(db, 7, now);
  const wk = periodDays(7, now);
  const first = db.prepare("SELECT day, followers FROM metrics_daily WHERE platform=? ORDER BY day LIMIT 1");
  const accounts: AccountCard[] = week.platforms.map((p) => {
    // Change over 7 days once we have that much history; until then, change since tracking began.
    const allViews = week.allTime[p.platform]?.views ?? 0;
    const reach = p.platform === "instagram" ? cachedReach(db, wk.from, wk.to, now) : null;
    if (p.followersChange !== null) return { platform: p.platform, followers: p.followers, change: p.followersChange, since: null, views: p.views, posts: p.posts, allViews, reach };
    const f = first.get(p.platform) as { day: string; followers: number | null } | undefined;
    const since = f && f.day < riyadhDay(now) ? f.day : null;
    return { platform: p.platform, followers: p.followers, change: since && f?.followers != null ? p.followers - f.followers : null, since, views: p.views, posts: p.posts, allViews, reach };
  });
  const sinces = accounts.map((a) => a.since).filter(Boolean) as string[];
  const total = {
    followers: accounts.reduce((n, a) => n + a.followers, 0),
    change: accounts.length && accounts.every((a) => a.change !== null) ? accounts.reduce((n, a) => n + (a.change ?? 0), 0) : null,
    since: sinces.length ? sinces.sort()[0] : null,
    views: accounts.reduce((n, a) => n + a.views, 0), posts: accounts.reduce((n, a) => n + a.posts, 0), allViews: week.allTime.total.views,
  };
  const upcoming = listPostsBetween(db, now.toISOString(), new Date(now.getTime() + 7 * 864e5).toISOString())
    .filter((p) => p.status !== "published").slice(0, 5);
  return { accounts, total, week, upcoming, best: nextBestSlots(db, now), facts: activeFacts(db, riyadhDay(now)).slice(0, 3), tasks: listTasks(db, "mine", me).slice(0, 3), updated: week.updated };
}
