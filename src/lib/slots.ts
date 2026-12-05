// Saved posting times: a weekday + hour the team posts at again and again ("Thursday 8 PM").
// Picking one keeps the weekday and hour and only moves the date to the next one coming up.
// Pure functions are shared by the composer (browser) and the server.
import type { Db } from "./db";
import { riyadhDay, riyadhToIso } from "./i18n";

export type Slot = { wd: number; time: string }; // wd: 0 = Sunday … 6 = Saturday (Riyadh)

const AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const EN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** The next date with this weekday whose time is still ahead (at least `leadMin` minutes from now). */
export function nextDate(slot: Slot, now = new Date(), leadMin = 15): string {
  const today = riyadhDay(now);
  let day = addDays(today, (slot.wd - weekdayOf(today) + 7) % 7);
  if (Date.parse(riyadhToIso(day, slot.time)) < now.getTime() + leadMin * 60_000) day = addDays(day, 7);
  return day;
}

export function slotLabel(slot: Slot, lang: "ar" | "en"): string {
  const [h, m] = slot.time.split(":").map(Number);
  const h12 = h % 12 || 12, mm = m ? `:${String(m).padStart(2, "0")}` : "";
  return lang === "ar" ? `${AR_DAYS[slot.wd]} ${h12}${mm} ${h < 12 ? "ص" : "م"}` : `${EN_DAYS[slot.wd]} ${h12}${mm} ${h < 12 ? "AM" : "PM"}`;
}

export function cleanSlots(input: unknown): Slot[] {
  if (!Array.isArray(input)) throw new Error("Saved times must be a list");
  const seen = new Set<string>(), out: Slot[] = [];
  for (const raw of input.slice(0, 20)) {
    const r = raw as Partial<Slot>;
    const wd = Number(r?.wd), time = String(r?.time ?? "");
    if (!Number.isInteger(wd) || wd < 0 || wd > 6 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || seen.has(`${wd} ${time}`)) continue;
    seen.add(`${wd} ${time}`); out.push({ wd, time });
  }
  // Week order starting Saturday (the Saudi week), then by hour.
  return out.sort((a, b) => ((a.wd + 1) % 7) - ((b.wd + 1) % 7) || a.time.localeCompare(b.time));
}
export function getSlots(db: Db): Slot[] {
  const v = (db.prepare("SELECT value FROM settings WHERE key='post_slots'").get() as { value: string } | undefined)?.value;
  try { return v ? cleanSlots(JSON.parse(v)) : []; } catch { return []; }
}
export function saveSlots(db: Db, slots: unknown): Slot[] {
  const clean = cleanSlots(slots);
  db.prepare("INSERT INTO settings(key,value) VALUES('post_slots',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(clean));
  return clean;
}

/** The next saved times that no post is booked at yet, soonest first. `taken`: scheduled times (UTC ISO) of posts already planned. */
export function freeTimes(slots: Slot[], taken: string[], count: number, now = new Date()): { day: string; time: string }[] {
  if (!slots.length || count <= 0) return [];
  const busy = new Set(taken.map((t) => new Date(t).toISOString()));
  const out: { day: string; time: string; at: string }[] = [];
  for (let week = 0; week < 26 && out.length < count + slots.length; week++) {
    for (const s of slots) {
      const day = addDays(nextDate(s, now), 7 * week), at = riyadhToIso(day, s.time);
      if (!busy.has(at)) out.push({ day, time: s.time, at });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, count).map(({ day, time }) => ({ day, time }));
}
