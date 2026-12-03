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
  { href: "/team", icon: "team", key: "nav_team" },
  { href: "/activity", icon: "history", key: "nav_activity" },
  { href: "/settings", icon: "settings", key: "nav_settings" },
];
export const DEFAULT_PINS = ["/", "/inbox", "/calendar", "/overview"];
const KNOWN = new Set(NAV_PAGES.map((p) => p.href));
const key = (userId: string) => `nav_pins:${userId}`;

/** Known pages only, no repeats, Home always first. */
export function cleanPins(pins: unknown): string[] {
  const list = Array.isArray(pins) ? pins.filter((h): h is string => typeof h === "string" && KNOWN.has(h)) : [];
  return ["/", ...new Set(list.filter((h) => h !== "/"))];
}

export function getPins(db: Db, userId: string): string[] {
  const raw = getSetting(db, key(userId));
  if (!raw) return DEFAULT_PINS;
  try { return cleanPins(JSON.parse(raw)); } catch { return DEFAULT_PINS; }
}

export function setPins(db: Db, userId: string, pins: unknown): string[] {
  const clean = cleanPins(pins);
  setSetting(db, key(userId), JSON.stringify(clean));
  return clean;
}
