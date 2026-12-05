import crypto from "node:crypto";
import { seal, open, SECRET_SETTINGS } from "./secret-box";
import type { Db } from "./db";
import { requireRole, getUser, type User } from "./users";
import { logActivity } from "./activity";
import { findEvergreenIssues } from "./evergreen";

import type { Platform, PostKind } from "./kinds";
export type { Platform, PostKind } from "./kinds";
export { targetsFor, KIND_TARGETS } from "./kinds";
export type PostStatus = "draft" | "approved" | "scheduled" | "publishing" | "published" | "partial" | "failed" | "missed";
/** manual: no API route right now (Snapchat), so a person posts it from the phone and marks it done. */
export type TargetStatus = "pending" | "publishing" | "published" | "failed" | "manual";
export type PublishResult = { ok: true; remoteId: string } | { ok: false; error: string; reconnect?: boolean; retryable: boolean };

export type Target = { platform: Platform; status: TargetStatus; attempts: number; nextAttemptAt: string | null; remoteId: string | null; error: string | null };
export type Post = {
  id: string; kind: PostKind; caption: string; scheduledAt: string; status: PostStatus; createdAt: string; mediaIds: string[]; targets: Target[];
  createdBy: string | null; updatedBy: string | null; approvedBy: string | null; version: number;
};
export type NewPost = { kind: PostKind; caption: string; scheduledAt: string; platforms: Platform[]; mediaIds: string[] };
export type DueTarget = { postId: string; platform: Platform; attempts: number; scheduledAt: string };
export type Account = { platform: Platform; handle: string | null; token: unknown; status: "connected" | "reconnect_needed" };


export const newId = (bytes = 12) => crypto.randomBytes(bytes).toString("base64url");
const now = () => new Date().toISOString();

type TargetRow = { platform: Platform; status: TargetStatus; attempts: number; next_attempt_at: string | null; remote_id: string | null; error: string | null };
type PostRow = { id: string; kind: PostKind; caption: string; scheduled_at: string; status: PostStatus; created_at: string; created_by: string | null; updated_by: string | null; approved_by: string | null; version: number };

function hydrate(db: Db, r: PostRow): Post {
  const targets = (db.prepare("SELECT * FROM post_targets WHERE post_id=? ORDER BY platform").all(r.id) as TargetRow[]).map((t) => ({
    platform: t.platform, status: t.status, attempts: t.attempts, nextAttemptAt: t.next_attempt_at, remoteId: t.remote_id, error: t.error,
  }));
  const mediaIds = (db.prepare("SELECT media_id FROM post_media WHERE post_id=? ORDER BY position").all(r.id) as { media_id: string }[]).map((m) => m.media_id);
  return { id: r.id, kind: r.kind, caption: r.caption, scheduledAt: r.scheduled_at, status: r.status, createdAt: r.created_at, mediaIds, targets,
    createdBy: r.created_by, updatedBy: r.updated_by, approvedBy: r.approved_by, version: r.version };
}

/** `by` is the signed-in person (editor or admin). Omitted only for system imports. */
export function createPost(db: Db, input: NewPost, by?: User): Post {
  if (by) requireRole(by, "editor");
  const id = newId();
  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO posts(id,kind,caption,scheduled_at,status,created_at,created_by,updated_by) VALUES(?,?,?,?,?,?,?,?)")
      .run(id, input.kind, input.caption, input.scheduledAt, "draft", now(), by?.id ?? null, by?.id ?? null);
    if (by) logActivity(db, by.id, "post.create", { type: "post", id }, { kind: input.kind });
    input.mediaIds.forEach((m, i) => db.prepare("INSERT INTO post_media(post_id,media_id,position) VALUES(?,?,?)").run(id, m, i));
    for (const p of new Set(input.platforms)) db.prepare("INSERT INTO post_targets(post_id,platform,status) VALUES(?,?,'pending')").run(id, p);
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  return getPost(db, id)!;
}

export function getPost(db: Db, id: string): Post | null {
  const r = db.prepare("SELECT * FROM posts WHERE id=?").get(id) as PostRow | undefined;
  return r ? hydrate(db, r) : null;
}

export function listPostsBetween(db: Db, fromIso: string, toIso: string): Post[] {
  return (db.prepare("SELECT * FROM posts WHERE scheduled_at BETWEEN ? AND ? ORDER BY scheduled_at, created_at").all(fromIso, toIso) as PostRow[]).map((r) => hydrate(db, r));
}

export function setPostStatus(db: Db, id: string, status: PostStatus): void {
  db.prepare("UPDATE posts SET status=? WHERE id=?").run(status, id);
}

export function dueTargets(db: Db, nowIso: string): DueTarget[] {
  return (db.prepare(`SELECT t.post_id postId, t.platform, t.attempts, p.scheduled_at scheduledAt FROM post_targets t JOIN posts p ON p.id=t.post_id
    WHERE p.status IN ('scheduled','publishing','partial') AND t.status='pending' AND p.scheduled_at<=? AND (t.next_attempt_at IS NULL OR t.next_attempt_at<=?)
    ORDER BY p.scheduled_at`).all(nowIso, nowIso) as DueTarget[]);
}

/** Records one attempt. For a retryable failure pass the next attempt time; pass null to mark the target failed. */
export function recordAttempt(db: Db, postId: string, platform: Platform, result: PublishResult, nextAttemptAt: string | null): void {
  if (result.ok) {
    db.prepare("UPDATE post_targets SET status='published', attempts=attempts+1, remote_id=?, error=NULL, next_attempt_at=NULL WHERE post_id=? AND platform=?").run(result.remoteId, postId, platform);
  } else {
    const status = nextAttemptAt ? "pending" : "failed";
    db.prepare("UPDATE post_targets SET status=?, attempts=attempts+1, error=?, next_attempt_at=? WHERE post_id=? AND platform=?").run(status, result.error, nextAttemptAt, postId, platform);
  }
}

export function getAccount(db: Db, platform: Platform): Account | null {
  const r = db.prepare("SELECT * FROM accounts WHERE platform=?").get(platform) as { platform: Platform; handle: string | null; token_json: string; status: Account["status"] } | undefined;
  return r ? { platform: r.platform, handle: r.handle, token: tokenOf(r.token_json), status: r.status } : null;
}

export function saveAccount(db: Db, a: Account): void {
  db.prepare(`INSERT INTO accounts(platform,handle,token_json,status,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(platform) DO UPDATE SET handle=excluded.handle, token_json=excluded.token_json, status=excluded.status, updated_at=excluded.updated_at`)
    .run(a.platform, a.handle, seal(JSON.stringify(a.token)), a.status, now());
}

/** An account's token (decrypted). Unreadable → empty, and the account shows as needing a reconnect. */
export function tokenOf(tokenJson: string): Record<string, unknown> {
  try { return JSON.parse(open(tokenJson) ?? "{}"); } catch { return {}; }
}

export function getSetting(db: Db, key: string): string | null {
  const v = (db.prepare("SELECT value FROM settings WHERE key=?").get(key) as { value: string } | undefined)?.value ?? null;
  return v !== null && SECRET_SETTINGS.has(key) ? open(v) : v;
}

export function setSetting(db: Db, key: string, value: string | null): void {
  if (value === null) db.prepare("DELETE FROM settings WHERE key=?").run(key);
  else db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, SECRET_SETTINGS.has(key) ? seal(value) : value);
}

export function setAccountStatus(db: Db, platform: Platform, status: Account["status"]): void {
  db.prepare("UPDATE accounts SET status=?, updated_at=? WHERE platform=?").run(status, now(), platform);
}


/** Someone else saved this post since it was loaded. `byName` is who, for «عدّله <name>، حدّث الصفحة». */
export class StaleVersionError extends Error {
  constructor(public byName: string | null) { super(`This post was edited by ${byName ?? "someone else"}; reload it first`); }
}
export class EvergreenError extends Error {
  constructor(public issues: ReturnType<typeof findEvergreenIssues>) { super(`Remove prices and numbers first: ${issues.map((i) => i.match).join(", ")}`); }
}

type PostPatch = { caption?: string; scheduledAt?: string; kind?: PostKind; mediaIds?: string[] };
const EDITABLE: PostStatus[] = ["draft", "approved", "scheduled", "missed", "failed"];

function bump(db: Db, id: string, version: number, set: string, args: (string | null)[], by: User): void {
  const r = db.prepare(`UPDATE posts SET ${set}, updated_by=?, version=version+1 WHERE id=? AND version=?`).run(...args, by.id, id, version);
  if (Number(r.changes) === 1) return;
  const cur = getPost(db, id);
  if (!cur) throw new Error("post not found");
  throw new StaleVersionError(cur.updatedBy ? getUser(db, cur.updatedBy)?.name ?? null : null);
}

/** Optimistic edit: `version` is the one the editor loaded. Approved posts go back to draft when their content changes. */
export function updatePost(db: Db, id: string, patch: PostPatch, version: number, by: User): Post {
  requireRole(by, "editor");
  const cur = getPost(db, id);
  if (!cur) throw new Error("post not found");
  if (!EDITABLE.includes(cur.status)) throw new Error(`a ${cur.status} post can't be edited`);
  const mediaChanged = patch.mediaIds !== undefined && patch.mediaIds.join() !== cur.mediaIds.join();
  const contentChanged = mediaChanged || (patch.caption !== undefined && patch.caption !== cur.caption) || (patch.kind !== undefined && patch.kind !== cur.kind);
  const sets: string[] = [], args: (string | null)[] = [];
  if (patch.caption !== undefined) { sets.push("caption=?"); args.push(patch.caption); }
  if (patch.scheduledAt !== undefined) { sets.push("scheduled_at=?"); args.push(patch.scheduledAt); }
  if (patch.kind !== undefined) { sets.push("kind=?"); args.push(patch.kind); }
  if (contentChanged && cur.status !== "draft") { sets.push("status='draft', approved_by=NULL"); }
  if (!sets.length && !mediaChanged) return cur;
  bump(db, id, version, sets.length ? sets.join(", ") : "caption=caption", args, by);
  if (mediaChanged) {
    db.prepare("DELETE FROM post_media WHERE post_id=?").run(id);
    patch.mediaIds!.forEach((m, i) => db.prepare("INSERT INTO post_media(post_id,media_id,position) VALUES(?,?,?)").run(id, m, i));
  }
  logActivity(db, by.id, "post.update", { type: "post", id }, { fields: Object.keys(patch) });
  return getPost(db, id)!;
}

/** Approve = schedule it. Blocked while the caption breaks the evergreen rule (on-image text is checked in the composer). */
export function approvePost(db: Db, id: string, version: number, by: User): Post {
  requireRole(by, "editor");
  const cur = getPost(db, id);
  if (!cur) throw new Error("post not found");
  const issues = findEvergreenIssues(cur.caption.split("— script —")[0]);
  if (issues.length) throw new EvergreenError(issues);
  if (cur.mediaIds.length === 0) throw new Error("Add the image or video first");
  bump(db, id, version, "status='scheduled', approved_by=?", [by.id], by);
  logActivity(db, by.id, "post.approve", { type: "post", id }, { scheduledAt: cur.scheduledAt });
  return getPost(db, id)!;
}

/** "Publish now" for a missed, failed or partly failed post: failed targets go back to pending, time becomes now. */
export function republish(db: Db, id: string, by: User, now = new Date()): Post {
  requireRole(by, "editor");
  const cur = getPost(db, id);
  if (!cur) throw new Error("post not found");
  if (!["missed", "failed", "partial", "scheduled"].includes(cur.status)) throw new Error(`a ${cur.status} post can't be published now`);
  db.exec("BEGIN");
  try {
    db.prepare("UPDATE post_targets SET status='pending', attempts=0, next_attempt_at=NULL, error=NULL WHERE post_id=? AND status='failed'").run(id);
    db.prepare("UPDATE posts SET status='scheduled', scheduled_at=?, updated_by=?, version=version+1 WHERE id=?").run(now.toISOString(), by.id, id);
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  logActivity(db, by.id, "post.publish_now", { type: "post", id }, undefined, now);
  return getPost(db, id)!;
}

/** A person posted the manual target (Snapchat) from their phone. */
export function markManualDone(db: Db, id: string, platform: Platform, by: User): Post {
  requireRole(by, "editor");
  const r = db.prepare("UPDATE post_targets SET status='published', error=NULL, attempts=attempts+1 WHERE post_id=? AND platform=? AND status='manual'").run(id, platform);
  if (Number(r.changes) !== 1) throw new Error("nothing to mark as posted");
  logActivity(db, by.id, "post.manual_done", { type: "post", id }, { platform });
  return getPost(db, id)!;
}

/** Only drafts and missed posts can be deleted; published history stays. */
export function deletePost(db: Db, id: string, by: User): void {
  requireRole(by, "editor");
  const cur = getPost(db, id);
  if (!cur) return;
  if (!["draft", "missed", "approved", "scheduled"].includes(cur.status)) throw new Error(`a ${cur.status} post can't be deleted`);
  db.prepare("DELETE FROM post_targets WHERE post_id=?").run(id);
  db.prepare("DELETE FROM post_media WHERE post_id=?").run(id);
  db.prepare("DELETE FROM posts WHERE id=?").run(id);
  logActivity(db, by.id, "post.delete", { type: "post", id }, { caption: cur.caption.slice(0, 60) });
}

/** Several posts at once (the Home queue). Each goes on its own, so one that can't be approved doesn't stop the rest. */
export function bulkPosts(db: Db, action: "approve" | "delete", items: { id: string; version: number }[], by: User): { done: number; failed: { id: string; message: string }[] } {
  requireRole(by, "editor");
  const failed: { id: string; message: string }[] = [];
  let done = 0;
  for (const it of items.slice(0, 100)) {
    try { if (action === "approve") approvePost(db, String(it.id), Number(it.version), by); else deletePost(db, String(it.id), by); done++; }
    catch (e) { failed.push({ id: String(it.id), message: (e as Error).message }); }
  }
  return { done, failed };
}

export type NeedsYou =
  | { kind: "approve"; post: Post }
  | { kind: "manual"; post: Post; platform: Platform }
  | { kind: "failed"; post: Post }
  | { kind: "missed"; post: Post }
  | { kind: "reconnect"; platform: Platform };

/** What a person must do now, most urgent first: broken connections, failures, missed, manual posts, then approvals. */
export function needsYou(db: Db): NeedsYou[] {
  const rows = (sql: string) => (db.prepare(sql).all() as PostRow[]).map((r) => hydrate(db, r));
  const out: NeedsYou[] = [];
  for (const a of db.prepare("SELECT platform FROM accounts WHERE status='reconnect_needed' ORDER BY platform").all() as { platform: Platform }[]) out.push({ kind: "reconnect", platform: a.platform });
  for (const p of rows("SELECT * FROM posts WHERE status IN ('failed','partial') ORDER BY scheduled_at DESC LIMIT 20")) if (p.targets.some((t) => t.status === "failed")) out.push({ kind: "failed", post: p });
  for (const p of rows("SELECT * FROM posts WHERE status='missed' ORDER BY scheduled_at DESC LIMIT 20")) out.push({ kind: "missed", post: p });
  for (const p of rows("SELECT p.* FROM posts p WHERE EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id=p.id AND t.status='manual') ORDER BY p.scheduled_at LIMIT 20"))
    for (const t of p.targets) if (t.status === "manual") out.push({ kind: "manual", post: p, platform: t.platform });
  for (const p of rows("SELECT * FROM posts WHERE status='draft' ORDER BY scheduled_at LIMIT 50")) out.push({ kind: "approve", post: p });
  return out;
}
