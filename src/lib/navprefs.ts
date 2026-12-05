// Each person's sidebar: which pages sit up front and in what order. The rest stay under "More".
import type { Db } from "./db";
import { getSetting, setSetting } from "./repo";

export type NavPage = { href: string; icon: string; key: string; also?: string[] };
/** Every page that can be pinned. `key` is the translation key of its name. */
export const NAV_PAGES: NavPage[] = [
  { href: "/", icon: "today", key: "nav_today" },
  { href: "/inbox", icon: "inbox", key: "nav_inbox" },
  { href: "/calendar", icon: "calendar", key: "nav_calendar" },
  { href: "/overview", icon: "chart", key: "nav_overview", also: ["/reports"] },
  { href: "/tasks", icon: "tasks", key: "nav_tasks" },
  { href: "/campaigns", icon: "flag", key: "nav_campaigns" },
  { href: "/library", icon: "folder", key: "nav_library" },
  { href: "/plan", icon: "edit", key: "nav_plan" },
  { href: "/facts", icon: "note", key: "nav_facts" },
  { href: "/cafes", icon: "cup", key: "nav_cafes" },
  { href: "/team", icon: "team", key: "nav_team" },
  { href: "/activity", icon: "history", key: "nav_activity" },
  { href: "/settings", icon: "settings", key: "nav_settings" },
];
export const DEFAULT_PINS = ["/", "/inbox", "/calendar", "/overview"];
const KNOWN = new Set(NAV_PAGES.map((p) => p.href));
const key = (userId: string) => `nav_pins:${userId}`;
const moreKey = (userId: string) => `nav_more:${userId}`;

const known = (list: unknown) => [...new Set(Array.isArray(list) ? list.filter((h): h is string => typeof h === "string" && KNOWN.has(h)) : [])];

/** Known pages only, no repeats, in the person's order. Home is always up front somewhere (it can move, not leave). */
export function cleanPins(pins: unknown): string[] {
  const list = known(pins);
  return list.includes("/") ? list : ["/", ...list];
}

/** The pages under "More", in the person's order; pages added later go at the end. */
export function getMore(db: Db, userId: string, pins = getPins(db, userId)): string[] {
  let saved: string[] = [];
  try { saved = known(JSON.parse(getSetting(db, moreKey(userId)) ?? "[]")); } catch { /* keep default */ }
  const rest = NAV_PAGES.map((p) => p.href).filter((h) => !pins.includes(h));
  return [...saved.filter((h) => rest.includes(h)), ...rest.filter((h) => !saved.includes(h))];
}

/** Pages nobody has used yet stay out of "More" until the first task or campaign exists (pinning one still shows it). */
export function unusedPages(db: Db): string[] {
  const none = (table: string) => { try { return !(db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get()); } catch { return false; } };
  return [...(none("tasks") ? ["/tasks"] : []), ...(none("campaigns") ? ["/campaigns"] : [])];
}

export function getPins(db: Db, userId: string): string[] {
  const raw = getSetting(db, key(userId));
  if (!raw) return DEFAULT_PINS;
  try { return cleanPins(JSON.parse(raw)); } catch { return DEFAULT_PINS; }
}

/** Saves the front list and, when given, the order under "More". */
export function setPins(db: Db, userId: string, pins: unknown, more?: unknown): string[] {
  const clean = cleanPins(pins);
  setSetting(db, key(userId), JSON.stringify(clean));
  if (more !== undefined) setSetting(db, moreKey(userId), JSON.stringify(known(more).filter((h) => !clean.includes(h))));
  return clean;
}
