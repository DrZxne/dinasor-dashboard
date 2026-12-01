// Report periods: presets (last N days) or a custom from/to range. Shared by server pages, CSV and the picker.
import type { Lang } from "./i18n";

export const PRESETS = [7, 30, 90, 365] as const;
/** "YYYY-MM-DD" as a readable date (Gregorian, Latin digits). Safe on server and client. */
export const fmtDay = (lang: Lang, d: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", year: "numeric" }) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { ...o, timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
export type RangeParams = { p?: string; from?: string; to?: string };
export type Range = { days: number; now: Date; custom: boolean; from: string; to: string; preset: number | null };

const DAY = 864e5;
const isDay = (s?: string) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? "") && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));
const riyadh = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10);

/** Custom ranges end at the close of `to` in Riyadh (never in the future) and can span up to two years. */
export function parseRange(sp: RangeParams, fallback = 30, nowD = new Date()): Range {
  if (sp.p === "custom" && isDay(sp.from) && isDay(sp.to)) {
    let [from, to] = [sp.from!, sp.to!];
    if (from > to) [from, to] = [to, from];
    const today = riyadh(nowD);
    if (to > today) to = today;
    if (from > to) from = to;
    const end = Math.min(Date.parse(`${to}T23:59:59.999+03:00`), nowD.getTime());
    const start = Date.parse(`${from}T00:00:00+03:00`);
    const days = Math.min(730, Math.max(1, Math.ceil((end - start) / DAY)));
    return { days, now: new Date(end), custom: true, from, to, preset: null };
  }
  const n = Number(sp.p);
  const days = (PRESETS as readonly number[]).includes(n) ? n : fallback;
  return { days, now: nowD, custom: false, from: riyadh(new Date(nowD.getTime() - days * DAY)), to: riyadh(nowD), preset: days };
}

/** Query string for a range, e.g. "p=7" or "p=custom&from=2026-11-01&to=2026-11-30". */
export const rangeQs = (r: Range) => (r.custom ? `p=custom&from=${r.from}&to=${r.to}` : `p=${r.days}`);
