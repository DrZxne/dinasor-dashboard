// WhatsApp customer service through Zernio (same key as Instagram/TikTok). Chats land in the Smart Inbox.
// Bot mode: Claude answers simple questions at once. Anything risky switches that chat to a person,
// sends a short holding message and alerts the team. A person replying also takes the chat over.
import crypto from "node:crypto";
import type { Db } from "./db";
import type { User } from "./users";
import { requireRole } from "./users";
import { getSetting, setSetting } from "./repo";
import { logActivity } from "./activity";
import { findEvergreenIssues } from "./evergreen";

export type WaAccount = { accountId: string; phone: string | null; name: string | null };
export type ChatMode = { mode: "bot" | "human"; by: string | null; since: string | null; reason: string | null };

/** What the bot may answer alone. Everything else (complaints, billing, partners, press, negativity, unclear) goes to a person. */
export const WA_BOT_CATEGORIES = new Set(["praise", "quiz_answer", "how_it_works", "cafes", "link", "question"]);
/** A chat a person took over goes back to the bot after this long without a person replying. */
export const HUMAN_HOURS = 24;
export const WA_HANDOFF_DEFAULT = "شكرًا لتواصلك مع ديناصور 🦖 وصلتنا رسالتك، وبيرد عليك أحد من فريقنا في أقرب وقت 🙏";

export function getWaAccount(db: Db): WaAccount | null {
  const v = getSetting(db, "wa_account");
  try { return v ? (JSON.parse(v) as WaAccount) : null; } catch { return null; }
}
export function setWaAccount(db: Db, a: WaAccount | null): void { setSetting(db, "wa_account", a ? JSON.stringify(a) : null); }

type ZAccountLike = { _id: string; platform: string; username?: string; displayName?: string; isActive?: boolean; selectedPhoneNumber?: unknown; phoneNumber?: unknown; verifiedName?: string };
/** Picks the active WhatsApp account from Zernio's account list. */
export function pickWhatsApp(accounts: ZAccountLike[]): WaAccount | null {
  const a = accounts.find((x) => x.platform === "whatsapp" && x.isActive !== false);
  if (!a) return null;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const phone = str(a.phoneNumber) ?? str(a.selectedPhoneNumber) ?? (str(a.username)?.match(/^\+?[\d\s()-]{7,}$/) ? str(a.username) : null);
  return { accountId: a._id, phone, name: str(a.verifiedName) ?? str(a.displayName) ?? str(a.username) };
}

export type WaSettings = { bot: boolean; handoff: string; hookOn: boolean };
export function waSettings(db: Db): WaSettings {
  return { bot: getSetting(db, "wa_bot") === "on", handoff: getSetting(db, "wa_handoff_text") ?? WA_HANDOFF_DEFAULT, hookOn: !!getSetting(db, "wa_hook_id") };
}
export function saveWaSettings(db: Db, s: { bot?: boolean; handoff?: string }, by: User): WaSettings {
  requireRole(by, "admin");
  if (s.handoff !== undefined) {
    const text = s.handoff.trim();
    if (!text) throw new Error("Write the holding message first");
    if (text.length > 600) throw new Error("Keep the holding message short (600 characters max)");
    if (findEvergreenIssues(text).length) throw new Error("No prices or numbers in the holding message");
    setSetting(db, "wa_handoff_text", text);
  }
  if (s.bot !== undefined) setSetting(db, "wa_bot", s.bot ? "on" : "off");
  logActivity(db, by.id, "whatsapp.settings", null, { bot: s.bot, handoff: s.handoff !== undefined });
  return waSettings(db);
}

export function chatMode(db: Db, conversationId: string, now = new Date()): ChatMode {
  const r = db.prepare("SELECT mode, by_user, since, reason FROM wa_chats WHERE conversation_id=?").get(conversationId) as { mode: string; by_user: string | null; since: string | null; reason: string | null } | undefined;
  if (!r || r.mode !== "human") return { mode: "bot", by: null, since: null, reason: null };
  if (r.since && now.getTime() - Date.parse(r.since) > HUMAN_HOURS * 3600_000) return { mode: "bot", by: null, since: null, reason: null };
  return { mode: "human", by: r.by_user, since: r.since, reason: r.reason };
}
/** Modes for many chats at once (for the inbox list). */
export function chatModes(db: Db, ids: string[], now = new Date()): Record<string, ChatMode> {
  return Object.fromEntries([...new Set(ids)].map((id) => [id, chatMode(db, id, now)]));
}
/** A person (or the bot, when `by` is null) hands this chat to the team. Refreshes the timer if already human. */
export function takeOver(db: Db, conversationId: string, by: User | null, reason: string, now = new Date()): void {
  if (by) requireRole(by, "editor");
  db.prepare(`INSERT INTO wa_chats(conversation_id, mode, by_user, since, reason) VALUES(?, 'human', ?, ?, ?)
    ON CONFLICT(conversation_id) DO UPDATE SET mode='human', by_user=COALESCE(excluded.by_user, wa_chats.by_user), since=excluded.since,
      reason=CASE WHEN wa_chats.mode='human' THEN wa_chats.reason ELSE excluded.reason END,
      handoff_sent_at=CASE WHEN wa_chats.mode='human' THEN wa_chats.handoff_sent_at ELSE NULL END`)
    .run(conversationId, by?.id ?? null, now.toISOString(), reason);
  logActivity(db, by?.id ?? null, "whatsapp.takeover", { type: "wa_chat", id: conversationId }, { reason }, now);
}
export function handBack(db: Db, conversationId: string, by: User, now = new Date()): void {
  requireRole(by, "editor");
  db.prepare("UPDATE wa_chats SET mode='bot', by_user=NULL, since=NULL, reason=NULL, handoff_sent_at=NULL WHERE conversation_id=?").run(conversationId);
  logActivity(db, by.id, "whatsapp.handback", { type: "wa_chat", id: conversationId }, undefined, now);
}
/** True once per human period: the holding message goes out only the first time. */
export function claimHandoff(db: Db, conversationId: string, now = new Date()): boolean {
  const r = db.prepare("UPDATE wa_chats SET handoff_sent_at=? WHERE conversation_id=? AND mode='human' AND handoff_sent_at IS NULL").run(now.toISOString(), conversationId);
  return Number(r.changes) === 1;
}

/** Secret path segment for the public webhook (/hooks/zernio/<secret>). */
export function hookSecret(db: Db): string {
  let s = getSetting(db, "wa_hook_secret");
  if (!s) { s = crypto.randomBytes(24).toString("base64url"); setSetting(db, "wa_hook_secret", s); }
  return s;
}
export function checkHookSecret(db: Db, given: string): boolean {
  const s = getSetting(db, "wa_hook_secret");
  if (!s || given.length !== s.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(s));
}

/** Friendlier text for WhatsApp send errors. */
export function waError(message: string): string {
  if (/131047|24.?hour|re-?engagement|TEMPLATE_REQUIRED/i.test(message)) return "WhatsApp only allows free replies within 24 hours of the customer's last message. Ask them to message again, or reply from the WhatsApp Business app.";
  if (/131056/.test(message)) return "Too many messages to this customer in a short time. Wait a minute and try again.";
  return message;
}
