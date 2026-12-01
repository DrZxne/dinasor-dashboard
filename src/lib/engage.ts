// Smart Inbox extras: filters, assign, tags, complete/reopen (single and bulk), collision detection,
// contact history and saved replies.
import type { Db } from "./db";
import { getItem, type InboxItem, type InboxStatus } from "./inbox";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";

export const OPEN: InboxStatus[] = ["new", "drafted", "needs_owner", "failed"];
export const DONE: InboxStatus[] = ["sent", "auto_sent", "dismissed"];
const q = (xs: string[]) => xs.map((x) => `'${x}'`).join(",");

export type Filters = {
  net?: "instagram" | "tiktok" | "whatsapp"; type?: "comment" | "dm"; st?: "open" | "done" | "all";
  who?: "me" | "none" | "all"; tag?: string; text?: string; id?: string;
};
export type Row = InboxItem & { assignee: string | null; tags: string[] };

const toRow = (r: Record<string, string | null>): Row => {
  const it = {
    id: r.id!, kind: r.kind, platform: r.platform, accountId: r.account_id, postId: r.post_id, commentId: r.comment_id, conversationId: r.conversation_id,
    author: r.author, authorName: r.author_name, text: r.text, postCaption: r.post_caption, postPicture: r.post_picture, permalink: r.permalink, createdAt: r.created_at,
    status: r.status, draft: r.draft, action: r.action, category: r.category, reason: r.reason, reply: r.reply, repliedBy: r.replied_by, repliedAt: r.replied_at, error: r.error,
  } as unknown as InboxItem;
  return { ...it, assignee: r.assignee, tags: r.tags ? (JSON.parse(r.tags) as string[]) : [] };
};

/** The inbox stream with Sprout-style filters. Open items: waiting-for-owner and failed first, then newest. */
export function inboxStream(db: Db, f: Filters, me: string, limit = 200): Row[] {
  const where: string[] = []; const args: (string | number)[] = [];
  const st = f.id ? "all" : f.st ?? "open";
  if (f.id) { where.push("id=?"); args.push(f.id); }
  if (st === "open") where.push(`status IN (${q(OPEN)})`); else if (st === "done") where.push(`status IN (${q(DONE)})`);
  if (f.net) { where.push("platform=?"); args.push(f.net); }
  if (f.type) { where.push("kind=?"); args.push(f.type); }
  if (f.who === "me") { where.push("assignee=?"); args.push(me); } else if (f.who === "none") where.push("assignee IS NULL");
  if (f.tag) { where.push("EXISTS (SELECT 1 FROM json_each(COALESCE(inbox.tags,'[]')) WHERE value=?)"); args.push(f.tag); }
  if (f.text) { where.push("(text LIKE ? OR author LIKE ? OR author_name LIKE ? OR post_caption LIKE ?)"); const like = `%${f.text}%`; args.push(like, like, like, like); }
  const sql = `SELECT * FROM inbox ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY CASE status WHEN 'needs_owner' THEN 0 WHEN 'failed' THEN 1 ELSE 2 END, created_at DESC LIMIT ?`;
  return (db.prepare(sql).all(...args, limit) as Record<string, string | null>[]).map(toRow);
}

/** Counts for the filter panel (open items only). */
export function inboxCounts(db: Db, me: string) {
  const one = (sql: string, ...a: string[]) => (db.prepare(sql).get(...a) as { n: number }).n;
  const open = `status IN (${q(OPEN)})`;
  return {
    open: one(`SELECT COUNT(*) n FROM inbox WHERE ${open}`),
    instagram: one(`SELECT COUNT(*) n FROM inbox WHERE ${open} AND platform='instagram'`),
    tiktok: one(`SELECT COUNT(*) n FROM inbox WHERE ${open} AND platform='tiktok'`),
    whatsapp: one(`SELECT COUNT(*) n FROM inbox WHERE ${open} AND platform='whatsapp'`),
    comment: one(`SELECT COUNT(*) n FROM inbox WHERE ${open} AND kind='comment'`),
    dm: one(`SELECT COUNT(*) n FROM inbox WHERE ${open} AND kind='dm'`),
    me: one(`SELECT COUNT(*) n FROM inbox WHERE ${open} AND assignee=?`, me),
    none: one(`SELECT COUNT(*) n FROM inbox WHERE ${open} AND assignee IS NULL`),
  };
}

export function allTags(db: Db): string[] {
  return (db.prepare("SELECT DISTINCT value FROM inbox, json_each(COALESCE(inbox.tags,'[]')) ORDER BY value").all() as { value: string }[]).map((r) => r.value);
}

export function assign(db: Db, ids: string[], userId: string | null, by: User): void {
  requireRole(by, "editor");
  const st = db.prepare("UPDATE inbox SET assignee=? WHERE id=?");
  for (const id of ids) st.run(userId, id);
  logActivity(db, by.id, "inbox.assign", ids.length === 1 ? { type: "inbox", id: ids[0] } : null, { count: ids.length, to: userId });
}

const cleanTag = (t: string) => t.trim().replace(/^#/, "").slice(0, 32);
export function setTags(db: Db, id: string, tags: string[], by: User): string[] {
  requireRole(by, "editor");
  const clean = [...new Set(tags.map(cleanTag).filter(Boolean))].slice(0, 8);
  db.prepare("UPDATE inbox SET tags=? WHERE id=?").run(clean.length ? JSON.stringify(clean) : null, id);
  return clean;
}

/** Mark handled without replying (Sprout's "Complete"). Already-answered items are left as they are. */
export function complete(db: Db, ids: string[], by: User): number {
  requireRole(by, "editor");
  const st = db.prepare(`UPDATE inbox SET status='dismissed', replied_by=? WHERE id=? AND status IN (${q(OPEN)})`);
  let n = 0;
  for (const id of ids) n += Number(st.run(by.id, id).changes);
  logActivity(db, by.id, "inbox.complete", ids.length === 1 ? { type: "inbox", id: ids[0] } : null, { count: n });
  return n;
}

export function reopen(db: Db, id: string, by: User): void {
  requireRole(by, "editor");
  db.prepare("UPDATE inbox SET status=CASE WHEN draft IS NULL THEN 'new' ELSE 'drafted' END, replied_by=NULL WHERE id=? AND status='dismissed'").run(id);
  logActivity(db, by.id, "inbox.reopen", { type: "inbox", id });
}

export const REPLY_LOCK_MS = 90_000;
/** Heartbeat while someone has the reply box open. Returns who else is replying (collision detection). */
export function replying(db: Db, id: string, by: User, now = new Date()): { userId: string; name: string } | null {
  db.prepare("DELETE FROM replying WHERE until<?").run(now.toISOString());
  const other = db.prepare("SELECT r.user_id userId, u.name FROM replying r JOIN users u ON u.id=r.user_id WHERE r.item_id=? AND r.user_id<>?").get(id, by.id) as { userId: string; name: string } | undefined;
  db.prepare("INSERT INTO replying(item_id,user_id,until) VALUES(?,?,?) ON CONFLICT(item_id) DO UPDATE SET user_id=CASE WHEN replying.user_id=excluded.user_id OR replying.until<? THEN excluded.user_id ELSE replying.user_id END, until=CASE WHEN replying.user_id=excluded.user_id THEN excluded.until ELSE replying.until END")
    .run(id, by.id, new Date(now.getTime() + REPLY_LOCK_MS).toISOString(), now.toISOString());
  return other ?? null;
}
export function stopReplying(db: Db, id: string, by: User): void {
  db.prepare("DELETE FROM replying WHERE item_id=? AND user_id=?").run(id, by.id);
}
/** Who is replying to what right now, for the stream badges. */
export function activeReplies(db: Db, now = new Date()): Record<string, string> {
  const rows = db.prepare("SELECT r.item_id id, u.name FROM replying r JOIN users u ON u.id=r.user_id WHERE r.until>=?").all(now.toISOString()) as { id: string; name: string }[];
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}

/** Earlier messages from the same person (Sprout's contact view / conversation history). */
export function contactHistory(db: Db, id: string, limit = 6): Row[] {
  const it = getItem(db, id);
  if (!it?.author) return [];
  return (db.prepare("SELECT * FROM inbox WHERE author=? AND platform=? AND id<>? ORDER BY created_at DESC LIMIT ?").all(it.author, it.platform, id, limit) as Record<string, string | null>[]).map(toRow);
}

export type SavedReply = { id: number; title: string; body: string };
export const listSaved = (db: Db) => db.prepare("SELECT id, title, body FROM saved_replies ORDER BY title").all() as SavedReply[];
export function addSaved(db: Db, title: string, body: string, by: User, now = new Date()): SavedReply {
  requireRole(by, "editor");
  if (!title.trim() || !body.trim()) throw new Error("Write a title and the reply");
  if (/\d+\s*(ريال|ر\.س|SAR|sar)|سعر|price/i.test(body)) throw new Error("Saved replies can't mention prices. Point people to the app instead.");
  const r = db.prepare("INSERT INTO saved_replies(title,body,created_by,created_at) VALUES(?,?,?,?)").run(title.trim().slice(0, 60), body.trim(), by.id, now.toISOString());
  return { id: Number(r.lastInsertRowid), title: title.trim(), body: body.trim() };
}
export function deleteSaved(db: Db, id: number, by: User): void {
  requireRole(by, "editor");
  db.prepare("DELETE FROM saved_replies WHERE id=?").run(id);
}
