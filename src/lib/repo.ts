import crypto from "node:crypto";
import type { Db } from "./db";

export type Platform = "instagram" | "x" | "tiktok" | "snapchat";
export type PostKind = "post" | "story" | "reel" | "video";
export type PostStatus = "draft" | "approved" | "scheduled" | "publishing" | "published" | "partial" | "failed" | "missed";
/** manual: no API route right now (Snapchat), so a person posts it from the phone and marks it done. */
export type TargetStatus = "pending" | "publishing" | "published" | "failed" | "manual";
export type PublishResult = { ok: true; remoteId: string } | { ok: false; error: string; reconnect?: boolean; retryable: boolean };

export type Target = { platform: Platform; status: TargetStatus; attempts: number; nextAttemptAt: string | null; remoteId: string | null; error: string | null };
export type Post = { id: string; kind: PostKind; caption: string; scheduledAt: string; status: PostStatus; createdAt: string; mediaIds: string[]; targets: Target[] };
export type NewPost = { kind: PostKind; caption: string; scheduledAt: string; platforms: Platform[]; mediaIds: string[] };
export type DueTarget = { postId: string; platform: Platform; attempts: number; scheduledAt: string };
export type Account = { platform: Platform; handle: string | null; token: unknown; status: "connected" | "reconnect_needed" };

const KIND_TARGETS: Record<PostKind, Platform[]> = {
  story: ["instagram", "snapchat"],
  post: ["instagram", "x"],
  reel: ["instagram", "tiktok", "snapchat", "x"],
  video: ["instagram", "tiktok", "snapchat", "x"],
};
export function targetsFor(kind: PostKind): Platform[] { return [...KIND_TARGETS[kind]]; }

export const newId = (bytes = 12) => crypto.randomBytes(bytes).toString("base64url");
const now = () => new Date().toISOString();

type TargetRow = { platform: Platform; status: TargetStatus; attempts: number; next_attempt_at: string | null; remote_id: string | null; error: string | null };
type PostRow = { id: string; kind: PostKind; caption: string; scheduled_at: string; status: PostStatus; created_at: string };

function hydrate(db: Db, r: PostRow): Post {
  const targets = (db.prepare("SELECT * FROM post_targets WHERE post_id=? ORDER BY platform").all(r.id) as TargetRow[]).map((t) => ({
    platform: t.platform, status: t.status, attempts: t.attempts, nextAttemptAt: t.next_attempt_at, remoteId: t.remote_id, error: t.error,
  }));
  const mediaIds = (db.prepare("SELECT media_id FROM post_media WHERE post_id=? ORDER BY position").all(r.id) as { media_id: string }[]).map((m) => m.media_id);
  return { id: r.id, kind: r.kind, caption: r.caption, scheduledAt: r.scheduled_at, status: r.status, createdAt: r.created_at, mediaIds, targets };
}

export function createPost(db: Db, input: NewPost): Post {
  const id = newId();
  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO posts(id,kind,caption,scheduled_at,status,created_at) VALUES(?,?,?,?,?,?)").run(id, input.kind, input.caption, input.scheduledAt, "draft", now());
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
  return r ? { platform: r.platform, handle: r.handle, token: JSON.parse(r.token_json), status: r.status } : null;
}

export function saveAccount(db: Db, a: Account): void {
  db.prepare(`INSERT INTO accounts(platform,handle,token_json,status,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(platform) DO UPDATE SET handle=excluded.handle, token_json=excluded.token_json, status=excluded.status, updated_at=excluded.updated_at`)
    .run(a.platform, a.handle, JSON.stringify(a.token), a.status, now());
}

export function getSetting(db: Db, key: string): string | null {
  return (db.prepare("SELECT value FROM settings WHERE key=?").get(key) as { value: string } | undefined)?.value ?? null;
}

export function setSetting(db: Db, key: string, value: string | null): void {
  if (value === null) db.prepare("DELETE FROM settings WHERE key=?").run(key);
  else db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, value);
}

export function setAccountStatus(db: Db, platform: Platform, status: Account["status"]): void {
  db.prepare("UPDATE accounts SET status=?, updated_at=? WHERE platform=?").run(status, now(), platform);
}
