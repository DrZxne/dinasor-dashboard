// Smart Inbox extras: filters, assign, tags, complete/reopen (single and bulk), collision detection,
// contact history and saved replies.
import type { Db } from "./db";
import { getItem, dmPicture, dmPictures, TIKTOK_DM_REPLIES, TIKTOK_DM_WINDOW_H, type InboxItem, type InboxStatus } from "./inbox";
import type { ZernioApi } from "./zernio-api";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";

export const OPEN: InboxStatus[] = ["new", "drafted", "needs_owner", "failed"];
export const DONE: InboxStatus[] = ["sent", "auto_sent", "dismissed"];
const q = (xs: string[]) => xs.map((x) => `'${x}'`).join(",");

export type Filters = {
  net?: "instagram" | "tiktok" | "whatsapp"; type?: "comment" | "dm"; st?: "open" | "done" | "all";
  who?: "me" | "none" | "all"; tag?: string; text?: string; id?: string;
};
export type ThreadMsg = { id: string; text: string; reply: string | null; createdAt: string };
/** One card. DMs from the same chat are grouped: `thread` holds the earlier messages, `count` the open ones. */
export type Row = InboxItem & { assignee: string | null; tags: string[]; thread?: ThreadMsg[]; count?: number };

/** Counting unit: a DM chat counts once, a comment counts once. */
export const UNIT = "COUNT(DISTINCT CASE WHEN kind='dm' AND conversation_id IS NOT NULL THEN 'c:'||conversation_id ELSE id END)";
const RANK: Record<string, number> = { needs_owner: 0, failed: 1 };

/** Expands item ids to every open message in the same DM chats (so one action covers the whole chat). */
export function chatIds(db: Db, ids: string[]): string[] {
  if (!ids.length) return [];
  const ph = ids.map(() => "?").join(",");
  const more = db.prepare(`SELECT id FROM inbox WHERE status IN (${q(OPEN)}) AND kind='dm' AND conversation_id IN (SELECT conversation_id FROM inbox WHERE id IN (${ph}) AND kind='dm' AND conversation_id IS NOT NULL)`)
    .all(...ids) as { id: string }[];
  return [...new Set([...ids, ...more.map((r) => r.id)])];
}

/** Groups DM rows by chat: the newest message carries the card (its draft answers the chat); the most urgent status wins. */
function groupChats(db: Db, rows: Row[]): Row[] {
  const groups = new Map<string, Row[]>();
  const order: string[] = [];
  for (const r of rows) {
    const key = r.kind === "dm" && r.conversationId ? `c:${r.conversationId}` : r.id;
    if (!groups.has(key)) { groups.set(key, []); order.push(key); }
    groups.get(key)!.push(r);
  }
  const thread = db.prepare("SELECT id, text, reply, created_at FROM inbox WHERE conversation_id=? AND kind='dm' AND created_at<? ORDER BY created_at DESC LIMIT 6");
  return order.map((key) => {
    const g = groups.get(key)!;
    if (!key.startsWith("c:")) return g[0];
    const latest = g.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
    const urgent = g.reduce((a, b) => ((RANK[b.status] ?? 9) < (RANK[a.status] ?? 9) ? b : a));
    const card: Row = { ...latest, count: g.length, tags: [...new Set(g.flatMap((x) => x.tags))], assignee: latest.assignee ?? g.find((x) => x.assignee)?.assignee ?? null };
    if ((RANK[urgent.status] ?? 9) < (RANK[latest.status] ?? 9)) Object.assign(card, { status: urgent.status, reason: urgent.reason, category: urgent.category, error: urgent.error });
    card.thread = (thread.all(latest.conversationId, latest.createdAt) as { id: string; text: string; reply: string | null; created_at: string }[])
      .reverse().map((t) => ({ id: t.id, text: t.text, reply: t.reply, createdAt: t.created_at }));
    return card;
  });
}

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
  return groupChats(db, (db.prepare(sql).all(...args, limit) as Record<string, string | null>[]).map(toRow));
}

/** Counts for the filter panel (open items only). */
export function inboxCounts(db: Db, me: string) {
  const one = (sql: string, ...a: string[]) => (db.prepare(sql.replace("COUNT(*)", UNIT)).get(...a) as { n: number }).n;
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
  for (const id of chatIds(db, ids)) st.run(userId, id);
  logActivity(db, by.id, "inbox.assign", ids.length === 1 ? { type: "inbox", id: ids[0] } : null, { count: ids.length, to: userId });
}

const cleanTag = (t: string) => t.trim().replace(/^#/, "").slice(0, 32);
export function setTags(db: Db, id: string, tags: string[], by: User): string[] {
  requireRole(by, "editor");
  const clean = [...new Set(tags.map(cleanTag).filter(Boolean))].slice(0, 8);
  const st = db.prepare("UPDATE inbox SET tags=? WHERE id=?");
  for (const x of chatIds(db, [id])) st.run(clean.length ? JSON.stringify(clean) : null, x);
  return clean;
}

/** Mark handled without replying (Sprout's "Complete"). Already-answered items are left as they are. */
export function complete(db: Db, ids: string[], by: User): number {
  requireRole(by, "editor");
  const st = db.prepare(`UPDATE inbox SET status='dismissed', replied_by=? WHERE id=? AND status IN (${q(OPEN)})`);
  let n = 0;
  for (const id of chatIds(db, ids)) n += Number(st.run(by.id, id).changes);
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

/** One line of the open chat: what they wrote ("in") or what we sent ("out"). */
export type ChatMsg = { id: string; dir: "in" | "out"; text: string; at: string; picture?: string | null;
  /** Comments only: the inbox item behind this line (actions and replies go to it) and its state on the platform. */
  item?: string; liked?: boolean; hidden?: boolean; pinned?: boolean };
type ChatRow = { id: string; text: string; reply: string | null; created_at: string; replied_at: string | null; post_picture: string | null; liked: number | null; hidden: number | null; pinned: number | null };

/** The whole conversation behind a card, oldest first. DMs come live from Zernio (both sides, replies sent from the phone too);
 *  what we saved is the fallback. Comments: this person's comments on the same post, with our replies. */
/** TikTok DMs: replies left in the window that opens with the customer's last message (10 within 48 h). */
export type ReplyWindow = { left: number; closesAt: string };
export function tiktokWindow(msgs: ChatMsg[]): ReplyWindow | null {
  const lastIn = [...msgs].reverse().find((m) => m.dir === "in");
  if (!lastIn) return null;
  const used = msgs.filter((m) => m.dir === "out" && m.at > lastIn.at).length;
  return { left: Math.max(0, TIKTOK_DM_REPLIES - used), closesAt: new Date(Date.parse(lastIn.at) + TIKTOK_DM_WINDOW_H * 3600_000).toISOString() };
}

export async function chatThread(db: Db, z: ZernioApi | null, id: string, limit = 50): Promise<{ msgs: ChatMsg[]; live: boolean; window: ReplyWindow | null }> {
  const it = getItem(db, id);
  if (!it) return { msgs: [], live: false, window: null };
  const win = (msgs: ChatMsg[]) => (it.platform === "tiktok" && it.kind === "dm" ? tiktokWindow(msgs) : null);
  const dm = it.kind === "dm" && !!it.conversationId;
  if (dm && z) {
    try {
      const msgs = (await z.messages(it.conversationId!, it.accountId, limit)).map((m): ChatMsg => {
        const picture = dmPictures(it.platform) ? dmPicture(m) : null;
        return { id: m.id, dir: m.direction === "outgoing" ? "out" : "in", text: m.message || (picture ? "" : "📎"), at: m.createdAt, picture };
      });
      msgs.sort((a, b) => a.at.localeCompare(b.at));
      return { msgs, live: true, window: win(msgs) };
    } catch { /* Zernio unreachable: show what we saved */ }
  }
  const cols = "id, text, reply, created_at, replied_at, post_picture, liked, hidden, pinned";
  const rows = (dm ? db.prepare(`SELECT ${cols} FROM inbox WHERE conversation_id=? AND kind='dm' ORDER BY created_at`).all(it.conversationId)
    : it.author ? db.prepare(`SELECT ${cols} FROM inbox WHERE kind='comment' AND post_id IS ? AND author=? ORDER BY created_at`).all(it.postId, it.author)
    : db.prepare(`SELECT ${cols} FROM inbox WHERE id=?`).all(id)) as ChatRow[];
  const msgs = rows.flatMap((r): ChatMsg[] => [
    { id: r.id, dir: "in", text: dm && r.post_picture && r.text === "📷" ? "" : r.text, at: r.created_at, picture: dm ? r.post_picture : null,
      ...(dm ? {} : { item: r.id, liked: !!r.liked, hidden: !!r.hidden, pinned: !!r.pinned }) },
    ...(r.reply ? [{ id: `${r.id}:reply`, dir: "out" as const, text: r.reply, at: r.replied_at ?? r.created_at }] : []),
  ]);
  msgs.sort((a, b) => a.at.localeCompare(b.at));
  return { msgs, live: false, window: win(msgs) };
}

export type SavedReply = { id: number; title: string; body: string };
/** Plain objects (not database rows): the list goes to the inbox, a client component. */
export const listSaved = (db: Db): SavedReply[] =>
  (db.prepare("SELECT id, title, body FROM saved_replies ORDER BY title").all() as SavedReply[]).map((r) => ({ id: r.id, title: r.title, body: r.body }));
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
