// Acting on comments from the inbox (like, hide, delete, pin, reply in DM) and AI drafts on request.
// Zernio endpoints: docs.zernio.com/comments/* (read 2026-12-05). What each platform allows is the platform's rule, not ours.
import type { Db } from "./db";
import type { Ai } from "./ai";
import type { ZernioApi } from "./zernio-api";
import { getItem, type InboxItem } from "./inbox";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";
import { factsForAi } from "./facts";
import { findEvergreenIssues } from "./evergreen";
import { chatThread } from "./engage";
import { igLikesOk } from "./connect";

export type CommentAction = "like" | "unlike" | "hide" | "unhide" | "delete" | "pin" | "unpin" | "private_reply";
export const COMMENT_ACTIONS: CommentAction[] = ["like", "unlike", "hide", "unhide", "delete", "pin", "unpin", "private_reply"];

/** Which actions a platform offers through Zernio (its comments page). Instagram likes need a Facebook-login connection. */
export const CAN: Record<string, Partial<Record<CommentAction, true>>> = {
  instagram: { like: true, unlike: true, hide: true, unhide: true, delete: true, private_reply: true },
  tiktok: { like: true, unlike: true, hide: true, unhide: true, pin: true, unpin: true },
  facebook: { like: true, unlike: true, hide: true, unhide: true, delete: true, private_reply: true },
  x: { like: true, unlike: true, hide: true, unhide: true },
  youtube: { delete: true },
};

/** Zernio/platform refusals in words the team can act on. */
export function actionError(msg: string): string {
  if (/instagram_likes_require_facebook_login/i.test(msg)) return "Liking Instagram comments needs Instagram connected in Zernio with the Facebook login option";
  if (/PLATFORM_LIMITATION|developer app/i.test(msg)) return "This platform doesn't allow that here (TikTok needs the Business connection in Zernio)";
  if (/privateReplyConsumed|already.*private/i.test(msg)) return "This comment already got its one DM reply (Instagram allows one, within 7 days)";
  if (/reconnect/i.test(msg)) return "Reconnect this account in Zernio, then try again";
  if (/account_read_only/i.test(msg)) return "This account is read-only in Zernio";
  if (/workspace_billing_required|402/.test(msg)) return "Zernio needs billing set up before it allows this action";
  return msg;
}

/** Runs one action on a comment and keeps our copy in step. Delete also completes the item. */
export async function commentAction(db: Db, z: ZernioApi, id: string, action: CommentAction, by: User, text = "", now = new Date()): Promise<InboxItem> {
  requireRole(by, "editor");
  const it = getItem(db, id);
  if (!it) throw new Error("not found");
  if (it.kind !== "comment" || !it.postId || !it.commentId) throw new Error("This works on comments only");
  if (!CAN[it.platform]?.[action]) throw new Error(`${it.platform} doesn't allow this on comments`);
  if (it.platform === "instagram" && (action === "like" || action === "unlike") && !igLikesOk(db))
    throw new Error(actionError("instagram_likes_require_facebook_login"));
  const args = [it.postId, it.accountId, it.commentId] as const;
  try {
    switch (action) {
      case "like": await z.likeComment(...args); db.prepare("UPDATE inbox SET liked=1 WHERE id=?").run(id); break;
      case "unlike": await z.unlikeComment(...args); db.prepare("UPDATE inbox SET liked=0 WHERE id=?").run(id); break;
      case "hide": await z.hideComment(...args); db.prepare("UPDATE inbox SET hidden=1 WHERE id=?").run(id); break;
      case "unhide": await z.unhideComment(...args); db.prepare("UPDATE inbox SET hidden=0 WHERE id=?").run(id); break;
      case "pin": await z.pinComment(...args); db.prepare("UPDATE inbox SET pinned=1 WHERE id=?").run(id); break;
      case "unpin": await z.unpinComment(...args); db.prepare("UPDATE inbox SET pinned=0 WHERE id=?").run(id); break;
      case "delete":
        await z.deleteComment(...args);
        db.prepare("UPDATE inbox SET status='dismissed', reason='Deleted from the platform', replied_by=? WHERE id=?").run(by.id, id);
        break;
      case "private_reply": {
        const body = text.trim();
        if (!body) throw new Error("Write the message first");
        if (findEvergreenIssues(body).length) throw new Error("No prices or numbers in replies: point them to the app");
        await z.privateReply(...args, body, `private:${id}`);
        db.prepare("UPDATE inbox SET status='sent', reply=?, replied_by=?, replied_at=?, error=NULL WHERE id=?").run(`(DM) ${body}`, by.id, now.toISOString(), id);
        break;
      }
    }
  } catch (e) { throw new Error(actionError((e as Error).message)); }
  logActivity(db, by.id, `inbox.${action}`, { type: "inbox", id }, { platform: it.platform }, now);
  return getItem(db, id)!;
}

/** A reply draft on request: to the message the person picked, with their note. Saved on the item so it survives a reload. */
export async function draftOnRequest(db: Db, z: ZernioApi | null, ai: Ai, id: string, opts: { focus?: string; note?: string }, by: User, now = new Date()) {
  requireRole(by, "editor");
  const it = getItem(db, id);
  if (!it) throw new Error("not found");
  const { msgs } = await chatThread(db, z, id, 30);
  const focus = (opts.focus ?? "").trim().slice(0, 2000) || it.text;
  // The conversation up to the picked message, so the AI answers that one and knows what came before.
  const upTo = msgs.findIndex((m) => m.dir === "in" && m.text === focus);
  const before = (upTo >= 0 ? msgs.slice(0, upTo) : msgs).slice(-12).map((m) => `${m.dir === "in" ? "Customer" : "Dinasor"}: ${m.text || "(picture)"}`);
  const examples = db.prepare("SELECT text, reply FROM inbox WHERE status='sent' AND reply IS NOT NULL AND reply<>COALESCE(draft,'') ORDER BY replied_at DESC LIMIT 10").all() as { text: string; reply: string }[];
  const d = await ai.draftReply({
    platform: it.platform, kind: it.kind, text: focus, author: it.authorName ?? it.author ?? "a follower", postCaption: it.postCaption ?? undefined,
    history: before, facts: factsForAi(db, now.toISOString().slice(0, 10)), examples, note: (opts.note ?? "").trim().slice(0, 1000) || undefined,
  });
  db.prepare("UPDATE inbox SET draft=?, category=?, reason=?, action=? WHERE id=?").run(d.reply, d.category, d.reason, d.action, id);
  logActivity(db, by.id, "inbox.ai_draft", { type: "inbox", id }, { platform: it.platform, note: !!opts.note }, now);
  return { reply: d.reply, category: d.category, reason: d.reason, wait: d.action === "wait", prices: findEvergreenIssues(d.reply).length > 0 };
}
