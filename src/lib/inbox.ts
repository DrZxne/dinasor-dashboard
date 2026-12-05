// Comments and DMs from Zernio (Instagram comments + DMs, TikTok comments), Claude drafts, human or auto send.
import type { Db } from "./db";
import type { Ai } from "./ai";
import type { ZernioApi, ZMessage } from "./zernio-api";
import { getSetting, setSetting, type Platform } from "./repo";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";
import { factsForAi } from "./facts";
import { getWaAccount, waSettings, chatMode, takeOver, claimHandoff, waError, WA_BOT_CATEGORIES } from "./whatsapp";

/** Inbox channels: the publishing platforms plus WhatsApp (customer service only). */
export type Channel = Platform | "whatsapp";

export type InboxStatus = "new" | "drafted" | "needs_owner" | "sent" | "auto_sent" | "dismissed" | "failed";
export type InboxItem = {
  id: string; kind: "comment" | "dm"; platform: Channel; accountId: string; postId: string | null; commentId: string | null; conversationId: string | null;
  author: string | null; authorName: string | null; text: string; postCaption: string | null; postPicture: string | null; permalink: string | null; createdAt: string;
  status: InboxStatus; draft: string | null; action: "auto" | "wait" | null; category: string | null; reason: string | null;
  reply: string | null; repliedBy: string | null; repliedAt: string | null; error: string | null;
};
type Row = Record<string, string | null>;
const toItem = (r: Row): InboxItem => ({
  id: r.id!, kind: r.kind as InboxItem["kind"], platform: r.platform as Channel, accountId: r.account_id!, postId: r.post_id, commentId: r.comment_id, conversationId: r.conversation_id,
  author: r.author, authorName: r.author_name, text: r.text!, postCaption: r.post_caption, postPicture: r.post_picture, permalink: r.permalink, createdAt: r.created_at!,
  status: r.status as InboxStatus, draft: r.draft, action: r.action as InboxItem["action"], category: r.category, reason: r.reason,
  reply: r.reply, repliedBy: r.replied_by, repliedAt: r.replied_at, error: r.error,
});

export const LOOKBACK_DAYS = 7;
export const LEARNING_DAYS = 14;
/** Categories that may ever be sent without a person, once learning mode is over and auto-send is switched on. */
export const AUTO_CATEGORIES = new Set(["praise", "quiz_answer", "how_it_works", "cafes", "link"]);

/** Instagram and TikTok accounts connected through Zernio. */
export function zernioAccounts(db: Db): { platform: Platform; accountId: string }[] {
  return (db.prepare("SELECT platform, token_json FROM accounts WHERE status='connected'").all() as { platform: Platform; token_json: string }[])
    .map((a) => ({ platform: a.platform, accountId: (JSON.parse(a.token_json) as { accountId?: string }).accountId ?? "" }))
    .filter((a) => a.accountId && (a.platform === "instagram" || a.platform === "tiktok"));
}

export function autoSendAllowed(db: Db, now = new Date()): boolean {
  const until = getSetting(db, "learning_until");
  return getSetting(db, "auto_send") === "on" && !!until && now.toISOString() >= until;
}

function insert(db: Db, i: Omit<InboxItem, "status" | "draft" | "action" | "category" | "reason" | "reply" | "repliedBy" | "repliedAt" | "error">): boolean {
  const r = db.prepare(`INSERT OR IGNORE INTO inbox(id,kind,platform,account_id,post_id,comment_id,conversation_id,author,author_name,text,post_caption,post_picture,permalink,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(i.id, i.kind, i.platform, i.accountId, i.postId, i.commentId, i.conversationId, i.author, i.authorName, i.text, i.postCaption, i.postPicture, i.permalink, i.createdAt);
  return Number(r.changes) === 1;
}

export type SyncReport = { added: number; drafted: number; autoSent: number; handoffs: number; errors: string[] };

/** First picture a customer sent (photo, shared post, story reply). Instagram only: WhatsApp media links need the API key. */
export function dmPicture(m: ZMessage): string | null {
  for (const a of m.attachments ?? []) {
    const u = a.url ?? a.payload?.url;
    if (u && /^https:\/\//.test(u) && /image|share|story|photo|ig_reel|reel|video/i.test(a.type ?? "")) return u;
  }
  return null;
}

/** Customer pictures we can show (Instagram, TikTok). WhatsApp media links need the API key. */
export const dmPictures = (platform: Channel) => platform === "instagram" || platform === "tiktok";

/** New DMs from one account's conversations (Instagram, TikTok or WhatsApp). */
async function pullDms(db: Db, z: ZernioApi, platform: "instagram" | "tiktok" | "whatsapp", accountId: string, since: string, now: Date, rep: SyncReport) {
  const key = `inbox_dm_since_${accountId}`;
  const dmSince = getSetting(db, key) ?? since;
  for (const conv of await z.conversations(accountId, dmSince)) {
    for (const m of await z.messages(conv.id, accountId)) {
      const pic = dmPictures(platform) ? dmPicture(m) : null;
      if (m.direction !== "incoming" || (!m.message && !pic) || m.createdAt < since) continue;
      // Picture links expire: refresh them on items we already have.
      if (pic) db.prepare("UPDATE inbox SET post_picture=? WHERE id=?").run(pic, `${platform}:m:${m.id}`);
      const author = platform === "whatsapp" ? (conv.whatsappUsername ?? conv.participantId ?? conv.participantUsername ?? null)
        : platform === "tiktok" ? (conv.participantUsername ?? conv.participantName ?? null) : (conv.participantUsername ?? null);
      if (insert(db, { id: `${platform}:m:${m.id}`, kind: "dm", platform, accountId, postId: null, commentId: null, conversationId: conv.id,
        author, authorName: conv.participantName ?? m.senderName ?? null, text: m.message || "📷", postCaption: null, postPicture: pic, permalink: conv.url ?? null, createdAt: m.createdAt })) rep.added++;
    }
  }
  setSetting(db, key, now.toISOString());
}

/** TikTok's DM rules, in words the team can act on (docs.zernio.com/platforms/tiktok/inbox). */
export const TIKTOK_DM_REPLIES = 10;
export const TIKTOK_DM_WINDOW_H = 48;
export function tiktokDmError(msg: string): string {
  if (/PLATFORM_LIMITATION|developer app/i.test(msg)) return "TikTok messages need the account reconnected in Zernio (Business connection) and a TikTok Business account";
  if (/window|48|limit|exceed|too many/i.test(msg)) return `TikTok only allows ${TIKTOK_DM_REPLIES} replies within ${TIKTOK_DM_WINDOW_H} hours of the customer's last message`;
  return msg;
}

/** WhatsApp only: called by the webhook so customers get an answer in seconds, not minutes. */
export async function syncWhatsApp(db: Db, z: ZernioApi, ai: Ai | null, now = new Date()): Promise<SyncReport> {
  const rep: SyncReport = { added: 0, drafted: 0, autoSent: 0, handoffs: 0, errors: [] };
  const wa = getWaAccount(db);
  if (!wa) return rep;
  try { await pullDms(db, z, "whatsapp", wa.accountId, new Date(now.getTime() - LOOKBACK_DAYS * 864e5).toISOString(), now, rep); }
  catch (e) { rep.errors.push(`whatsapp: ${(e as Error).message}`); }
  if (ai) await draftPending(db, z, ai, rep, now);
  return rep;
}

/** One pass: pull new comments/DMs, draft replies for new items, auto-send only what is allowed. */
export async function syncInbox(db: Db, z: ZernioApi, ai: Ai | null, now = new Date()): Promise<SyncReport> {
  const rep: SyncReport = { added: 0, drafted: 0, autoSent: 0, handoffs: 0, errors: [] };
  if (!getSetting(db, "learning_until")) setSetting(db, "learning_until", new Date(now.getTime() + LEARNING_DAYS * 864e5).toISOString());
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 864e5).toISOString();
  for (const acc of zernioAccounts(db)) {
    try {
      for (const post of (await z.commentedPosts(acc.accountId, 8)).filter((p) => (p.commentCount ?? 0) > 0)) {
        // Refresh the thumbnail on existing items too (platform image links expire).
        if (post.picture) db.prepare("UPDATE inbox SET post_picture=? WHERE post_id=?").run(post.picture, post.id);
        const flat = (await z.comments(post.id, acc.accountId)).flatMap((c) => [c, ...(c.replies ?? [])]);
        for (const c of flat) {
          if (c.from?.isOwner || !c.message || c.createdTime < since) continue;
          if (insert(db, { id: `${acc.platform}:c:${c.id}`, kind: "comment", platform: acc.platform, accountId: acc.accountId, postId: post.id, commentId: c.id, conversationId: null,
            author: c.from?.username ?? null, authorName: c.from?.name ?? null, text: c.message, postCaption: post.content ?? null, postPicture: post.picture ?? null, permalink: post.permalink ?? null, createdAt: c.createdTime })) rep.added++;
          // State changed in the app shows here too. Likes: only TikTok reports them (elsewhere "false" means unknown).
          db.prepare("UPDATE inbox SET hidden=COALESCE(?,hidden), liked=CASE WHEN ? IS NULL THEN liked ELSE ? END WHERE id=?")
            .run(typeof c.isHidden === "boolean" ? Number(c.isHidden) : null, ...(acc.platform === "tiktok" && typeof c.isLiked === "boolean" ? [Number(c.isLiked), Number(c.isLiked)] : [null, null]), `${acc.platform}:c:${c.id}`);
        }
      }
      if (acc.platform === "instagram") await pullDms(db, z, "instagram", acc.accountId, since, now, rep);
    } catch (e) { rep.errors.push(`${acc.platform}: ${(e as Error).message}`); }
    // TikTok DMs on their own: a refusal there (personal account, old connection) must not hide the comments above.
    if (acc.platform === "tiktok") {
      try { await pullDms(db, z, "tiktok", acc.accountId, since, now, rep); }
      catch (e) { rep.errors.push(`tiktok messages: ${tiktokDmError((e as Error).message)}`); }
    }
  }
  const wa = getWaAccount(db);
  if (wa) {
    try { await pullDms(db, z, "whatsapp", wa.accountId, since, now, rep); }
    catch (e) { rep.errors.push(`whatsapp: ${(e as Error).message}`); }
  }
  if (ai) await draftPending(db, z, ai, rep, now);
  return rep;
}

/** Drafts on sync only when something acts on them right away: the WhatsApp bot, or auto-send once switched on.
 *  Otherwise a person asks for a draft (the AI button), so no credits go on replies nobody uses (owner, 2026-12-05). */
async function draftPending(db: Db, z: ZernioApi, ai: Ai, rep: SyncReport, now: Date) {
  const auto = autoSendAllowed(db, now), bot = waSettings(db).bot;
  if (!auto && !bot) return;
  const pending = (db.prepare(`SELECT * FROM inbox WHERE status='new' ${auto ? "" : "AND platform='whatsapp'"} ORDER BY created_at LIMIT 10`).all() as Row[]).map(toItem);
  if (!pending.length) return;
  const facts = factsForAi(db, now.toISOString().slice(0, 10));
  const examples = (db.prepare("SELECT text, reply FROM inbox WHERE status='sent' AND reply IS NOT NULL AND reply<>COALESCE(draft,'') ORDER BY replied_at DESC LIMIT 10").all() as { text: string; reply: string }[]);
  const stale = new Date(now.getTime() - 5 * 60_000).toISOString();
  for (const it of pending) {
    // Claim first: the webhook and the 2-minute sync can run at the same time; only one may answer.
    const claimed = db.prepare("UPDATE inbox SET claimed_at=? WHERE id=? AND status='new' AND (claimed_at IS NULL OR claimed_at<?)").run(now.toISOString(), it.id, stale);
    if (Number(claimed.changes) !== 1) continue;
    try {
      // Several DMs in a row get one answer, to the last of them (the card shows the whole chat).
      if (it.kind === "dm" && db.prepare("SELECT 1 FROM inbox WHERE conversation_id=? AND status='new' AND created_at>? LIMIT 1").get(it.conversationId, it.createdAt)) {
        db.prepare("UPDATE inbox SET status='dismissed', reason='Answered together with the next message' WHERE id=?").run(it.id);
        continue;
      }
      const history = it.kind === "dm" ? (db.prepare("SELECT text, reply FROM inbox WHERE conversation_id=? AND id<>? AND created_at<=? ORDER BY created_at DESC LIMIT 6").all(it.conversationId, it.id, it.createdAt) as { text: string; reply: string | null }[])
        .reverse().flatMap((r) => [`Customer: ${r.text}`, ...(r.reply ? [`Dinasor: ${r.reply}`] : [])]) : undefined;
      const d = await ai.draftReply({ platform: it.platform, kind: it.kind, text: it.text, author: it.authorName ?? it.author ?? "a follower", postCaption: it.postCaption ?? undefined, history, facts, examples });
      const status: InboxStatus = d.action === "wait" ? "needs_owner" : "drafted";
      db.prepare("UPDATE inbox SET status=?, draft=?, action=?, category=?, reason=? WHERE id=?").run(status, d.reply, d.action, d.category, d.reason, it.id);
      rep.drafted++;
      if (it.platform === "whatsapp") { await whatsappBot(db, z, { ...it, draft: d.reply }, d, rep, now); continue; }
      if (d.action === "auto" && AUTO_CATEGORIES.has(d.category) && autoSendAllowed(db, now)) {
        await deliver(db, z, { ...it, draft: d.reply }, d.reply, null, now);
        db.prepare("UPDATE inbox SET status='auto_sent' WHERE id=?").run(it.id);
        rep.autoSent++;
      }
    } catch (e) { rep.errors.push(`draft ${it.id}: ${(e as Error).message}`); }
  }
}

/** Bot on: answer simple questions now; anything risky goes to a person with a holding message. Bot off: drafts only. */
async function whatsappBot(db: Db, z: ZernioApi, it: InboxItem, d: { reply: string; action: string; category: string }, rep: SyncReport, now: Date) {
  const s = waSettings(db);
  const conv = it.conversationId!;
  if (!s.bot) return;
  if (chatMode(db, conv, now).mode === "human") { db.prepare("UPDATE inbox SET status='needs_owner' WHERE id=?").run(it.id); return; }
  if (d.action === "auto" && WA_BOT_CATEGORIES.has(d.category)) {
    await deliver(db, z, it, d.reply, null, now);
    db.prepare("UPDATE inbox SET status='auto_sent' WHERE id=?").run(it.id);
    rep.autoSent++;
    return;
  }
  takeOver(db, conv, null, d.category, now);
  db.prepare("UPDATE inbox SET status='needs_owner' WHERE id=?").run(it.id);
  rep.handoffs++;
  if (claimHandoff(db, conv, now)) {
    try { await z.sendMessage(conv, it.accountId, s.handoff, `handoff:${it.id}`); logActivity(db, null, "whatsapp.handoff", { type: "inbox", id: it.id }, { category: d.category }, now); }
    catch (e) { rep.errors.push(`handoff ${it.id}: ${waError((e as Error).message)}`); }
  }
}

async function deliver(db: Db, z: ZernioApi, it: InboxItem, text: string, byId: string | null, now: Date) {
  if (it.kind === "comment") await z.replyComment(it.postId!, it.accountId, it.commentId!, text, `reply:${it.id}`);
  else await z.sendMessage(it.conversationId!, it.accountId, text, `reply:${it.id}`);
  db.prepare("UPDATE inbox SET status='sent', reply=?, replied_by=?, replied_at=?, error=NULL WHERE id=?").run(text, byId, now.toISOString(), it.id);
  logActivity(db, byId, "inbox.reply", { type: "inbox", id: it.id }, { platform: it.platform, kind: it.kind }, now);
}

export function getItem(db: Db, id: string): InboxItem | null {
  const r = db.prepare("SELECT * FROM inbox WHERE id=?").get(id) as Row | undefined;
  return r ? toItem(r) : null;
}

/** A person sends (possibly edited) text. Edits become examples for future drafts. */
export async function sendReply(db: Db, z: ZernioApi, id: string, text: string, by: User, now = new Date()): Promise<InboxItem> {
  requireRole(by, "editor");
  const it = getItem(db, id);
  if (!it) throw new Error("not found");
  if (it.status === "sent" || it.status === "auto_sent") throw new Error("Already answered");
  const body = text.trim();
  if (!body) throw new Error("Write a reply first");
  try { await deliver(db, z, it, body, by.id, now); }
  catch (e) {
    const raw = (e as Error).message;
    const msg = it.platform === "whatsapp" ? waError(raw) : it.platform === "tiktok" && it.kind === "dm" ? tiktokDmError(raw) : raw;
    db.prepare("UPDATE inbox SET status='failed', error=? WHERE id=?").run(msg, id);
    throw new Error(msg);
  }
  // One reply answers the whole chat: earlier open messages in it count as answered too.
  if (it.kind === "dm" && it.conversationId)
    db.prepare("UPDATE inbox SET status='sent', replied_by=?, replied_at=? WHERE conversation_id=? AND kind='dm' AND id<>? AND created_at<=? AND status IN ('new','drafted','needs_owner','failed')")
      .run(by.id, now.toISOString(), it.conversationId, it.id, it.createdAt);
  // A person answering a WhatsApp chat takes it over: the bot stays quiet there until handed back (or 24 h pass).
  if (it.platform === "whatsapp" && it.conversationId) takeOver(db, it.conversationId, by, "reply", now);
  return getItem(db, id)!;
}

export function dismissItem(db: Db, id: string, by: User): void {
  requireRole(by, "editor");
  db.prepare("UPDATE inbox SET status='dismissed', replied_by=? WHERE id=?").run(by.id, id);
  logActivity(db, by.id, "inbox.dismiss", { type: "inbox", id });
}

export type InboxFilter = "needs" | "auto" | "all";
export function listInbox(db: Db, filter: InboxFilter, limit = 100): InboxItem[] {
  const where = filter === "needs" ? "status IN ('new','drafted','needs_owner','failed')" : filter === "auto" ? "status='auto_sent'" : "1=1";
  return (db.prepare(`SELECT * FROM inbox WHERE ${where} ORDER BY CASE status WHEN 'needs_owner' THEN 0 WHEN 'failed' THEN 1 ELSE 2 END, created_at DESC LIMIT ?`).all(limit) as Row[]).map(toItem);
}
/** Open work: a DM chat counts once, however many messages it has. */
export const inboxWaiting = (db: Db) => (db.prepare("SELECT COUNT(DISTINCT CASE WHEN kind='dm' AND conversation_id IS NOT NULL THEN 'c:'||conversation_id ELSE id END) n FROM inbox WHERE status IN ('new','drafted','needs_owner','failed')").get() as { n: number }).n;
