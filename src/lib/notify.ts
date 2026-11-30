// Slack (incoming webhook) and Web Push to every subscribed phone or computer.
import webpush from "web-push";
import type { Db } from "./db";
import { getSetting, setSetting } from "./repo";

export async function postSlack(webhookUrl: string, text: string, fetchFn: typeof fetch = fetch): Promise<void> {
  if (!/^https:\/\/hooks\.slack\.com\//.test(webhookUrl)) throw new Error("Use a Slack incoming webhook URL (https://hooks.slack.com/...)");
  const r = await fetchFn(webhookUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  if (!r.ok) throw new Error(`Slack said ${r.status}`);
}

/** VAPID keys are made once and kept in settings, so subscriptions survive restarts. */
export function vapidKeys(db: Db): { publicKey: string; privateKey: string } {
  const saved = getSetting(db, "vapid");
  if (saved) return JSON.parse(saved);
  const k = webpush.generateVAPIDKeys();
  setSetting(db, "vapid", JSON.stringify(k));
  return k;
}

export function saveSubscription(db: Db, userId: string, sub: { endpoint: string }): void {
  db.prepare("INSERT INTO push_subs(endpoint,user_id,sub,created_at) VALUES(?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id, sub=excluded.sub")
    .run(sub.endpoint, userId, JSON.stringify(sub), new Date().toISOString());
}

/** Sends to active people's devices; drops subscriptions the browser has revoked. */
export async function notifyAll(db: Db, msg: { title: string; body: string; url?: string; tag?: string }): Promise<number> {
  const subs = db.prepare("SELECT s.endpoint, s.sub FROM push_subs s JOIN users u ON u.id=s.user_id WHERE u.status='active'").all() as { endpoint: string; sub: string }[];
  if (!subs.length) return 0;
  const k = vapidKeys(db);
  webpush.setVapidDetails("mailto:noreply@dinasor.invalid", k.publicKey, k.privateKey);
  let n = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(JSON.parse(s.sub), JSON.stringify({ ...msg, url: msg.url ?? "/" }), { TTL: 3600 }); n++; }
    catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) db.prepare("DELETE FROM push_subs WHERE endpoint=?").run(s.endpoint); }
  }
  return n;
}
