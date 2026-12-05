// Secrets at rest: API keys, webhook links and account tokens are encrypted in the database (AES-256-GCM),
// so a copied database or backup file is useless without this PC's .env. The key is derived from SESSION_SECRET.
// Changing SESSION_SECRET signs everyone out AND makes saved keys unreadable: paste them again in Settings.
import crypto from "node:crypto";
import type { Db } from "./db";

const PREFIX = "enc1:";
/** Settings rows that hold secrets. Everything else (hashtag sets, saved times…) stays readable. */
export const SECRET_SETTINGS = new Set(["zernio_api_key", "bundle_api_key", "anthropic_api_key", "ig_app_id", "ig_app_secret", "x_client_id", "x_client_secret",
  "slack_webhook", "vapid", "wa_hook_secret"]);

let cached: { secret: string; key: Buffer } | null = null;
function key(): Buffer | null {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) return null; // tests and tools without .env: stored as is
  if (cached?.secret !== s) cached = { secret: s, key: Buffer.from(crypto.hkdfSync("sha256", s, "dinasor-dashboard", "data-at-rest-v1", 32)) };
  return cached.key;
}

export const isSealed = (v: string) => v.startsWith(PREFIX);

export function seal(plain: string): string {
  const k = key();
  if (!k || isSealed(plain)) return plain;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

/** The plain value, or null if it can't be read (wrong or missing SESSION_SECRET): the key then counts as not set. */
export function open(stored: string): string | null {
  if (!isSealed(stored)) return stored;
  const k = key();
  if (!k) { console.error("[secret-box] SESSION_SECRET missing: saved keys can't be read"); return null; }
  try {
    const raw = Buffer.from(stored.slice(PREFIX.length), "base64url");
    const d = crypto.createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch { console.error("[secret-box] a saved secret can't be read (SESSION_SECRET changed?)"); return null; }
}

/** At start-up: encrypt anything still stored in plain text (older installs). */
export function sealExisting(db: Db): number {
  if (!key()) return 0;
  let n = 0;
  for (const r of db.prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[]) {
    if (SECRET_SETTINGS.has(r.key) && !isSealed(r.value)) { db.prepare("UPDATE settings SET value=? WHERE key=?").run(seal(r.value), r.key); n++; }
  }
  for (const r of db.prepare("SELECT platform, token_json FROM accounts").all() as { platform: string; token_json: string }[]) {
    if (!isSealed(r.token_json)) { db.prepare("UPDATE accounts SET token_json=? WHERE platform=?").run(seal(r.token_json), r.platform); n++; }
  }
  return n;
}
