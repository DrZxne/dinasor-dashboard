// Publishing extras: calendar notes, campaigns, the asset library and UTM links.
import fs from "node:fs";
import path from "node:path";
import type { Db } from "./db";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";

/* ---------- calendar notes (e.g. "National Coffee Day", "Black Friday starts") ---------- */
export type CalNote = { id: number; day: string; text: string; by: string | null };
export function notesBetween(db: Db, from: string, to: string): CalNote[] {
  // Plain objects: the notes go to a client component.
  return (db.prepare("SELECT n.id, n.day, n.text, u.name by FROM cal_notes n LEFT JOIN users u ON u.id=n.created_by WHERE n.day>=? AND n.day<=? ORDER BY n.day, n.id").all(from, to) as CalNote[]).map((r) => ({ ...r }));
}
export function addNote(db: Db, day: string, text: string, by: User, now = new Date()): CalNote {
  requireRole(by, "editor");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Bad day");
  const body = text.trim().slice(0, 120);
  if (!body) throw new Error("Write the note first");
  const r = db.prepare("INSERT INTO cal_notes(day,text,created_by,created_at) VALUES(?,?,?,?)").run(day, body, by.id, now.toISOString());
  logActivity(db, by.id, "note.add", { type: "note", id: String(r.lastInsertRowid) }, { day, text: body }, now);
  return { id: Number(r.lastInsertRowid), day, text: body, by: by.name };
}
export function deleteNote(db: Db, id: number, by: User): void {
  requireRole(by, "editor");
  db.prepare("DELETE FROM cal_notes WHERE id=?").run(id);
}

/* ---------- campaigns ---------- */
export const CAMPAIGN_COLORS = ["#FFC425", "#CDA06A", "#8BA88A", "#E07A5F", "#6C8EBF", "#B07AA1"];
export type Campaign = { id: number; name: string; color: string; startDay: string | null; endDay: string | null; goal: string | null; archived: number; posts: number };
export function listCampaigns(db: Db, includeArchived = false): Campaign[] {
  return db.prepare(`SELECT c.id, c.name, c.color, c.start_day startDay, c.end_day endDay, c.goal, c.archived,
      (SELECT COUNT(*) FROM posts p WHERE p.campaign_id=c.id) + (SELECT COUNT(*) FROM library l WHERE l.campaign_id=c.id) posts
    FROM campaigns c ${includeArchived ? "" : "WHERE c.archived=0"} ORDER BY c.archived, COALESCE(c.start_day, c.created_at) DESC`).all() as Campaign[];
}
export const getCampaign = (db: Db, id: number) => listCampaigns(db, true).find((c) => c.id === id) ?? null;

export type CampaignInput = { name: string; color?: string; startDay?: string | null; endDay?: string | null; goal?: string | null };
const day = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
export function createCampaign(db: Db, input: CampaignInput, by: User, now = new Date()): Campaign {
  requireRole(by, "editor");
  const name = input.name?.trim();
  if (!name) throw new Error("Name the campaign");
  const used = listCampaigns(db).length;
  const color = CAMPAIGN_COLORS.includes(input.color ?? "") ? input.color! : CAMPAIGN_COLORS[used % CAMPAIGN_COLORS.length];
  const r = db.prepare("INSERT INTO campaigns(name,color,start_day,end_day,goal,created_by,created_at) VALUES(?,?,?,?,?,?,?)")
    .run(name.slice(0, 60), color, day(input.startDay), day(input.endDay), input.goal?.trim() || null, by.id, now.toISOString());
  logActivity(db, by.id, "campaign.create", { type: "campaign", id: String(r.lastInsertRowid) }, { name }, now);
  return getCampaign(db, Number(r.lastInsertRowid))!;
}
export function updateCampaign(db: Db, id: number, patch: Partial<CampaignInput> & { archived?: boolean }, by: User): Campaign {
  requireRole(by, "editor");
  const c = getCampaign(db, id);
  if (!c) throw new Error("not found");
  db.prepare("UPDATE campaigns SET name=?, color=?, start_day=?, end_day=?, goal=?, archived=? WHERE id=?").run(
    patch.name?.trim() || c.name, CAMPAIGN_COLORS.includes(patch.color ?? "") ? patch.color! : c.color,
    patch.startDay !== undefined ? day(patch.startDay) : c.startDay, patch.endDay !== undefined ? day(patch.endDay) : c.endDay,
    patch.goal !== undefined ? patch.goal?.trim() || null : c.goal, patch.archived === undefined ? c.archived : patch.archived ? 1 : 0, id);
  return getCampaign(db, id)!;
}
/** Tag a scheduled post or an already-published library post with a campaign (null clears it). */
export function setCampaign(db: Db, target: { postId?: string; remoteId?: string }, campaignId: number | null, by: User): void {
  requireRole(by, "editor");
  if (target.postId) db.prepare("UPDATE posts SET campaign_id=? WHERE id=?").run(campaignId, target.postId);
  if (target.remoteId) db.prepare("UPDATE library SET campaign_id=? WHERE remote_id=?").run(campaignId, target.remoteId);
}

/** Campaign results: library posts tagged directly, or published from a post that carries the campaign. */
export function campaignStats(db: Db, id: number) {
  const rows = db.prepare(`SELECT remote_id id, platform, caption, permalink, thumbnail, published_at publishedAt, views, likes, comments, shares, saves FROM library
     WHERE campaign_id=? OR remote_id IN (SELECT t.remote_id FROM post_targets t JOIN posts p ON p.id=t.post_id WHERE p.campaign_id=? AND t.remote_id IS NOT NULL)
     ORDER BY published_at DESC`).all(id, id) as { id: string; platform: string; caption: string; permalink: string | null; thumbnail: string | null; publishedAt: string | null; views: number; likes: number; comments: number; shares: number; saves: number }[];
  const scheduled = (db.prepare("SELECT COUNT(*) n FROM posts WHERE campaign_id=? AND status IN ('draft','approved','scheduled')").get(id) as { n: number }).n;
  const sum = (k: "views" | "likes" | "comments" | "shares" | "saves") => rows.reduce((n, r) => n + (r[k] ?? 0), 0);
  const engagements = sum("likes") + sum("comments") + sum("shares") + sum("saves");
  return { posts: rows, scheduled, views: sum("views"), likes: sum("likes"), comments: sum("comments"), shares: sum("shares"), engagements, rate: sum("views") ? engagements / sum("views") : 0 };
}

/* ---------- asset library ---------- */
export type Asset = { id: string; mime: string; name: string | null; tags: string[]; createdAt: string; uses: number; width: number | null; height: number | null };
export function listAssets(db: Db, filter: { type?: "image" | "video"; tag?: string; text?: string } = {}): Asset[] {
  const where: string[] = []; const args: string[] = [];
  if (filter.type) { where.push("m.mime LIKE ?"); args.push(`${filter.type}/%`); }
  if (filter.tag) { where.push("EXISTS (SELECT 1 FROM json_each(COALESCE(m.tags,'[]')) WHERE value=?)"); args.push(filter.tag); }
  if (filter.text) { where.push("(m.name LIKE ? OR m.tags LIKE ?)"); args.push(`%${filter.text}%`, `%${filter.text}%`); }
  return (db.prepare(`SELECT m.id, m.mime, m.name, m.tags, m.created_at createdAt, m.width, m.height, (SELECT COUNT(*) FROM post_media pm WHERE pm.media_id=m.id) uses
     FROM media m ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY m.created_at DESC LIMIT 300`).all(...args) as (Omit<Asset, "tags"> & { tags: string | null })[])
    .map((a) => ({ ...a, tags: a.tags ? (JSON.parse(a.tags) as string[]) : [] }));
}
export function assetTags(db: Db): string[] {
  return (db.prepare("SELECT DISTINCT value FROM media, json_each(COALESCE(media.tags,'[]')) ORDER BY value").all() as { value: string }[]).map((r) => r.value);
}
export function updateAsset(db: Db, id: string, patch: { name?: string; tags?: string[] }, by: User): void {
  requireRole(by, "editor");
  if (patch.name !== undefined) db.prepare("UPDATE media SET name=? WHERE id=?").run(patch.name.trim().slice(0, 80) || null, id);
  if (patch.tags !== undefined) {
    const clean = [...new Set(patch.tags.map((t) => t.trim().replace(/^#/, "").slice(0, 32)).filter(Boolean))].slice(0, 10);
    db.prepare("UPDATE media SET tags=? WHERE id=?").run(clean.length ? JSON.stringify(clean) : null, id);
  }
}

/** Deletes a library file. Refused while a post that hasn't fully gone out uses it; published posts only lose the preview here.
 *  The nightly backup keeps a copy. */
export function deleteAsset(db: Db, dataDir: string, id: string, by: User): { deleted: boolean; waiting: number } {
  requireRole(by, "editor");
  const m = db.prepare("SELECT path FROM media WHERE id=?").get(id) as { path: string } | undefined;
  if (!m) return { deleted: false, waiting: 0 };
  const waiting = (db.prepare("SELECT COUNT(DISTINCT p.id) n FROM post_media pm JOIN posts p ON p.id=pm.post_id WHERE pm.media_id=? AND p.status<>'published'").get(id) as { n: number }).n;
  if (waiting) return { deleted: false, waiting };
  db.prepare("DELETE FROM post_media WHERE media_id=?").run(id);
  db.prepare("DELETE FROM media WHERE id=?").run(id);
  try { fs.unlinkSync(path.join(dataDir, m.path)); } catch { /* already gone */ }
  logActivity(db, by.id, "asset.delete", { type: "media", id });
  return { deleted: true, waiting: 0 };
}

/* ---------- UTM links (Sprout's URL tracking) ---------- */
export function utm(url: string, p: { source: string; medium?: string; campaign?: string; content?: string }): string {
  const u = new URL(url);
  const set = (k: string, v?: string) => { if (v && v.trim()) u.searchParams.set(k, v.trim().toLowerCase().replace(/\s+/g, "_")); };
  set("utm_source", p.source); set("utm_medium", p.medium ?? "social"); set("utm_campaign", p.campaign); set("utm_content", p.content);
  return u.toString();
}
