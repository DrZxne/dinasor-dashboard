// One page per platform: which platforms get a page, and the per-day numbers those pages chart.
import type { Db } from "./db";
import type { Platform } from "./repo";
import type { Line } from "./lines";
import { getWaAccount } from "./whatsapp";
import { dayAdd } from "./account-daily";

export type Net = Platform | "whatsapp";
export const NET_LABEL: Record<Net, string> = { instagram: "Instagram", tiktok: "TikTok", snapchat: "Snapchat", x: "X", whatsapp: "WhatsApp" };
export const isNet = (v: string): v is Net => v in NET_LABEL;
/** Platforms whose comments and DMs reach the inbox. */
export const HAS_INBOX: Net[] = ["instagram", "tiktok", "whatsapp"];
/** Platforms whose account numbers (views per day, followers) we get. */
export const HAS_STATS: Net[] = ["instagram", "tiktok"];

/** Instagram, TikTok and Snapchat always; X and WhatsApp once they're connected or have something to show. */
export function shownNets(db: Db, lines: Line[]): Net[] {
  const has = (sql: string, p: string) => !!db.prepare(sql).get(p);
  const x = lines.find((l) => l.platform === "x");
  const out: Net[] = ["instagram", "tiktok", "snapchat"];
  if (x?.state === "on" || x?.state === "stopped" || has("SELECT 1 FROM library WHERE platform=? LIMIT 1", "x")) out.push("x");
  if (getWaAccount(db) || has("SELECT 1 FROM inbox WHERE platform=? LIMIT 1", "whatsapp")) out.push("whatsapp");
  return out;
}

/** The account's views for each day from `from` to `to` (inclusive); NaN for days we don't have (yet). */
export function viewsByDay(db: Db, net: Net, from: string, to: string): { days: string[]; values: number[] } {
  const rows = db.prepare("SELECT day, views FROM account_daily WHERE platform=? AND views IS NOT NULL AND day>=? AND day<=?").all(net, from, to) as { day: string; views: number }[];
  const by = new Map(rows.map((r) => [r.day, r.views]));
  const days: string[] = [];
  for (let d = from; d <= to && days.length < 800; d = dayAdd(d, 1)) days.push(d);
  return { days, values: days.map((d) => by.get(d) ?? NaN) };
}

/** TikTok profile views in a period (null when we have no figures for it). */
export function profileViews(db: Db, net: Net, from: string, to: string): number | null {
  const r = db.prepare("SELECT COUNT(profile_views) n, COALESCE(SUM(profile_views),0) v FROM account_daily WHERE platform=? AND day>=? AND day<=?").get(net, from, to) as { n: number; v: number };
  return r.n ? r.v : null;
}

/** Link to the account's public profile. */
export function profileUrl(net: Net, handle: string | null): string | null {
  const h = handle?.replace(/^@/, "").trim();
  if (!h) return null;
  return ({ instagram: `https://www.instagram.com/${h}/`, tiktok: `https://www.tiktok.com/@${h}`, snapchat: `https://www.snapchat.com/add/${h}`, x: `https://x.com/${h}`, whatsapp: null } as Record<Net, string | null>)[net];
}
