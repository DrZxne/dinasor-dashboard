// Partner cafés. The team keeps the list in a Google Sheet; the dashboard reads it every hour (and on "Sync now").
// The sheet can have just names, or a header row with Name / City / Instagram / Logo columns.
// Cafés that disappear from the sheet are kept as "left", so their logo and notes survive if they come back.
import type { Db } from "./db";
import { getSetting, setSetting } from "./repo";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";
import { saveMedia } from "./media";

export const DEFAULT_CAFE_SHEET = "https://docs.google.com/spreadsheets/d/1HFhQJV6W-BS4lQaVNVkYqGaa7vGxKuksA325DOzzP8U/edit?gid=0#gid=0";
export type Cafe = { id: number; name: string; city: string | null; instagram: string | null; logoMediaId: string | null; active: boolean; firstSeen: string; lastSeen: string };
type Row = { id: number; name: string; city: string | null; instagram: string | null; logo_media_id: string | null; active: number; first_seen: string; last_seen: string };
const toCafe = (r: Row): Cafe => ({ id: r.id, name: r.name, city: r.city, instagram: r.instagram, logoMediaId: r.logo_media_id, active: !!r.active, firstSeen: r.first_seen, lastSeen: r.last_seen });

/** Same café whatever the spacing or capital letters. */
export const cafeKey = (name: string) => name.normalize("NFKC").toLowerCase().replace(/[\s‏‎]+/g, " ").trim();
/** "@swaj.sa", "instagram.com/swaj.sa/" → "swaj.sa". */
export function cleanHandle(v: string | null | undefined): string | null {
  const s = String(v ?? "").trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#\s]/)[0];
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s.toLowerCase() : null;
}

/** The sheet's share link → its CSV download. Only Google Sheets links, so the dashboard never fetches anything else. */
export function sheetCsvUrl(link: string): string {
  const u = new URL(link.trim());
  const id = u.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/)?.[1];
  if (u.protocol !== "https:" || u.hostname !== "docs.google.com" || !id) throw new Error("Paste the Google Sheet's link (docs.google.com/spreadsheets/…)");
  const gid = (u.searchParams.get("gid") ?? u.hash.match(/gid=(\d+)/)?.[1] ?? "0").replace(/\D/g, "") || "0";
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
}

/** Plain CSV (quotes, commas and line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

type SheetCafe = { name: string; city: string | null; instagram: string | null; logo: string | null };
const HEAD = { name: /^(name|café|cafe|coffee|shop|الاسم|اسم|المقهى|اسم المقهى|الكوفي)$/i, city: /^(city|المدينة|مدينة)$/i, instagram: /^(instagram|insta|ig|انستقرام|انستغرام|الانستقرام)$/i, logo: /^(logo|الشعار|لوقو|لوجو)$/i };

/** Rows → cafés. Without a header row the first column is the name. */
export function readSheet(rows: string[][]): SheetCafe[] {
  if (!rows.length) return [];
  const head = rows[0].map((c) => c.toLowerCase());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const hasHead = col(HEAD.name) >= 0 || col(HEAD.instagram) >= 0 || col(HEAD.city) >= 0;
  const ni = hasHead ? Math.max(0, col(HEAD.name)) : 0, ci = hasHead ? col(HEAD.city) : -1, ii = hasHead ? col(HEAD.instagram) : -1, li = hasHead ? col(HEAD.logo) : -1;
  const seen = new Set<string>(), out: SheetCafe[] = [];
  for (const r of hasHead ? rows.slice(1) : rows) {
    const name = (r[ni] ?? "").replace(/\s+/g, " ").trim();
    if (!name || seen.has(cafeKey(name))) continue;
    seen.add(cafeKey(name));
    const logo = li >= 0 && /^https:\/\//.test(r[li] ?? "") ? r[li] : null;
    out.push({ name, city: ci >= 0 ? r[ci] || null : null, instagram: ii >= 0 ? cleanHandle(r[ii]) : null, logo });
  }
  return out;
}

export const sheetLink = (db: Db) => getSetting(db, "cafe_sheet_url") || DEFAULT_CAFE_SHEET;

export type SyncResult = { total: number; added: string[]; left: string[]; back: string[] };

/** Reads the sheet and updates the list. New and departed cafés are also logged in "What's new" (not on the very first sync). */
export async function syncCafes(db: Db, fetchFn: typeof fetch = fetch, now = new Date()): Promise<SyncResult> {
  const res = await fetchFn(sheetCsvUrl(sheetLink(db)), { redirect: "follow", headers: { accept: "text/csv" } });
  const text = await res.text();
  if (!res.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error("The café sheet can't be read: share it as \"Anyone with the link can view\"");
  const list = readSheet(parseCsv(text));
  if (!list.length) throw new Error("The café sheet is empty");
  const at = now.toISOString();
  const firstSync = !(db.prepare("SELECT 1 FROM cafes LIMIT 1").get());
  const r: SyncResult = { total: list.length, added: [], left: [], back: [] };
  db.exec("BEGIN");
  try {
    const keys = new Set<string>();
    list.forEach((c, i) => {
      const key = cafeKey(c.name); keys.add(key);
      const old = db.prepare("SELECT id, active FROM cafes WHERE key=?").get(key) as { id: number; active: number } | undefined;
      if (!old) {
        db.prepare("INSERT INTO cafes(key,name,city,instagram,active,first_seen,last_seen,sheet_order) VALUES(?,?,?,?,1,?,?,?)").run(key, c.name, c.city, c.instagram, at, at, i);
        r.added.push(c.name);
      } else {
        if (!old.active) r.back.push(c.name);
        // The sheet wins when it has a value; otherwise what the team typed here stays.
        db.prepare("UPDATE cafes SET name=?, city=COALESCE(?,city), instagram=COALESCE(?,instagram), active=1, last_seen=?, sheet_order=? WHERE id=?").run(c.name, c.city, c.instagram, at, i, old.id);
      }
      if (c.logo) setSetting(db, `cafe_logo_url:${key}`, c.logo);
    });
    for (const o of db.prepare("SELECT id, key, name FROM cafes WHERE active=1").all() as { id: number; key: string; name: string }[]) {
      if (!keys.has(o.key)) { db.prepare("UPDATE cafes SET active=0 WHERE id=?").run(o.id); r.left.push(o.name); }
    }
    if (!firstSync) {
      const log = db.prepare("INSERT INTO whats_new(at,line,type,cafe,summary,created_by) VALUES(?,?,?,?,?,NULL)");
      for (const n of [...r.added, ...r.back]) log.run(at, `New partner café: ${n}`, "cafe_added", n, `مقهى شريك جديد: ${n}`);
      for (const n of r.left) log.run(at, `Café left: ${n}`, "cafe_removed", n, `مقهى خرج من القائمة: ${n}`);
    }
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  setSetting(db, "cafes_synced_at", at);
  setSetting(db, "cafes_sync_error", null);
  return r;
}

export function listCafes(db: Db): Cafe[] {
  return (db.prepare("SELECT * FROM cafes ORDER BY active DESC, COALESCE(sheet_order, 1e9), name").all() as Row[]).map(toCafe);
}
export function getCafe(db: Db, id: number): Cafe | null {
  const r = db.prepare("SELECT * FROM cafes WHERE id=?").get(id) as Row | undefined;
  return r ? toCafe(r) : null;
}

/** City, Instagram handle or logo typed in the dashboard. */
export function updateCafe(db: Db, id: number, p: { city?: string | null; instagram?: string | null; logoMediaId?: string | null }, by: User): Cafe {
  requireRole(by, "editor");
  const c = getCafe(db, id);
  if (!c) throw new Error("Café not found");
  if (p.instagram !== undefined && p.instagram && !cleanHandle(p.instagram)) throw new Error("That doesn't look like an Instagram username");
  db.prepare("UPDATE cafes SET city=?, instagram=?, logo_media_id=? WHERE id=?").run(
    p.city !== undefined ? (String(p.city ?? "").trim().slice(0, 40) || null) : c.city,
    p.instagram !== undefined ? cleanHandle(p.instagram) : c.instagram,
    p.logoMediaId !== undefined ? p.logoMediaId : c.logoMediaId, id);
  logActivity(db, by.id, "cafe.update", null, { cafe: c.name });
  return getCafe(db, id)!;
}

const LOGO_TYPES: Record<string, string> = { "image/png": "image/png", "image/jpeg": "image/jpeg", "image/jpg": "image/jpeg", "image/webp": "image/webp" };

/** Downloads a picture (a logo link from the sheet, or Instagram's profile picture) and keeps a copy, since those links expire. */
async function keepPicture(db: Db, dataDir: string, url: string, fetchFn: typeof fetch): Promise<string> {
  if (!/^https:\/\//.test(url)) throw new Error("Logo link must start with https://");
  const res = await fetchFn(url, { redirect: "follow" });
  const mime = LOGO_TYPES[(res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase()];
  const bytes = Buffer.from(await res.arrayBuffer());
  if (!res.ok || !mime || bytes.length > 3_000_000 || bytes.length < 100) throw new Error("The logo link isn't a PNG, JPG or WebP picture");
  return saveMedia(db, dataDir, bytes, mime).id;
}

/**
 * The café's real logo = its Instagram profile picture, read through bundle.social's official Instagram lookup
 * (Meta's Business Discovery; needs Instagram connected in bundle.social with Facebook login). No scraping.
 */
export async function findLogo(db: Db, dataDir: string, id: number, by: User, fetchFn: typeof fetch = fetch): Promise<Cafe> {
  requireRole(by, "editor");
  const c = getCafe(db, id);
  if (!c) throw new Error("Café not found");
  const fromSheet = getSetting(db, `cafe_logo_url:${cafeKey(c.name)}`);
  let picture: string | null = fromSheet;
  if (!picture) {
    if (!c.instagram) throw new Error("Add the café's Instagram username first");
    const key = getSetting(db, "bundle_api_key"), teamId = getSetting(db, "bundle_team_id");
    if (!key || !teamId) throw new Error("Add the bundle.social key in Settings first");
    const res = await fetchFn(`https://api.bundle.social/api/v1/misc/instagram/tags?teamId=${encodeURIComponent(teamId)}&username=${encodeURIComponent(c.instagram)}`, { headers: { "x-api-key": key } });
    const j = (await res.json().catch(() => ({}))) as { exists?: boolean; data?: { profile_picture_url?: string; name?: string } | null; message?: string | string[]; type?: string };
    if (res.status === 401 || res.status === 403 || j.type === "RECONNECT_REQUIRED" || (!res.ok && /facebook|connect/i.test(String(j.message ?? ""))))
      throw new Error("Logo lookup needs Instagram connected in bundle.social with Facebook login (bundle.social → Connect → Instagram)");
    if (!res.ok) throw new Error(`Instagram lookup: ${Array.isArray(j.message) ? j.message.join("; ") : j.message ?? res.statusText}`);
    if (!j.exists || !j.data) throw new Error(`@${c.instagram} isn't a business or creator account (or the name is wrong): upload the logo instead`);
    picture = j.data.profile_picture_url ?? null;
    if (!picture) throw new Error(`@${c.instagram} has no profile picture`);
  }
  const mediaId = await keepPicture(db, dataDir, picture, fetchFn);
  db.prepare("UPDATE cafes SET logo_media_id=? WHERE id=?").run(mediaId, id);
  logActivity(db, by.id, "cafe.logo", null, { cafe: c.name });
  return getCafe(db, id)!;
}

/** For the AI: which cafés are partners right now (so a reply never names one that left). */
export function cafesForAi(db: Db): string {
  const list = listCafes(db).filter((c) => c.active);
  if (!list.length) return "";
  return `Partner cafés right now (${list.length}): ${list.map((c) => c.name + (c.city ? ` (${c.city})` : "")).join(", ")}.`;
}

export function setSheetLink(db: Db, link: string, by: User): void {
  requireRole(by, "admin");
  sheetCsvUrl(link); // throws if it isn't a Google Sheet
  setSetting(db, "cafe_sheet_url", link.trim());
  logActivity(db, by.id, "cafe.sheet", null, {});
}
