import crypto from "node:crypto";
import type { Db } from "./db";
import type { Config } from "./config";
import { getAccount, saveAccount, setAccountStatus, getSetting, setSetting, type Platform } from "./repo";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";
import { IG_API } from "../publish/instagram";
import { X_API } from "../publish/x";
import { ZERNIO_API } from "../publish/zernio";
import { pickWhatsApp, setWaAccount } from "./whatsapp";

/* ---------- app credentials: Settings (admin UI) wins over .env, so a new admin never edits files ---------- */
export const CRED_KEYS = ["ig_app_id", "ig_app_secret", "x_client_id", "x_client_secret", "zernio_api_key", "anthropic_api_key"] as const;
export type CredKey = (typeof CRED_KEYS)[number];
const ENV_OF: Record<CredKey, keyof Config> = { ig_app_id: "igAppId", ig_app_secret: "igAppSecret", x_client_id: "xClientId", x_client_secret: "xClientSecret", zernio_api_key: "zernioApiKey", anthropic_api_key: "anthropicApiKey" };
export function getCred(db: Db, cfg: Partial<Config>, key: CredKey): string | undefined {
  return getSetting(db, key) ?? (cfg[ENV_OF[key]] as string | undefined) ?? undefined;
}
export function setCreds(db: Db, values: Partial<Record<CredKey, string>>, by: User): CredKey[] {
  requireRole(by, "admin");
  const changed: CredKey[] = [];
  for (const k of CRED_KEYS) if (k in values) { const v = values[k]?.trim(); setSetting(db, k, v ? v : null); changed.push(k); }
  if (changed.length) logActivity(db, by.id, "settings.keys", null, { changed }); // names only, never values
  return changed;
}

/* ---------- OAuth state: HMAC-signed, bound to platform + person, 10 minutes ---------- */
const STATE_MS = 10 * 60_000;
const b64 = (s: string) => Buffer.from(s).toString("base64url");
const mac = (secret: string, s: string) => crypto.createHmac("sha256", secret).update(s).digest("base64url");
export type OAuthState = { platform: Platform; userId: string; nonce: string };

export function signState(secret: string, st: OAuthState, now = new Date()): string {
  const body = b64(JSON.stringify({ ...st, exp: now.getTime() + STATE_MS }));
  return `${body}.${mac(secret, body)}`;
}
export function verifyState(secret: string, token: string | null | undefined, platform: Platform, now = new Date()): OAuthState | null {
  const [body, sig] = String(token ?? "").split(".");
  if (!body || !sig) return null;
  const want = mac(secret, body);
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try {
    const st = JSON.parse(Buffer.from(body, "base64url").toString()) as OAuthState & { exp: number };
    return st.platform === platform && st.exp >= now.getTime() ? { platform: st.platform, userId: st.userId, nonce: st.nonce } : null;
  } catch { return null; }
}

export function pkce() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  return { verifier, challenge: crypto.createHash("sha256").update(verifier).digest("base64url") };
}

/** A platform refused the login or key; the message is safe to show. */
export class ConnectError extends Error {}
async function json(res: Response, what: string): Promise<Record<string, unknown>> {
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = j.error as { message?: string } | string | undefined;
    const msg = typeof err === "string" ? err : err?.message ?? (j.error_description as string) ?? (j.detail as string) ?? res.statusText;
    throw new ConnectError(`${what}: ${msg}`);
  }
  return j;
}

/* ---------- Instagram (Instagram API with Instagram Login) ---------- */
export type IgApp = { appId: string; appSecret: string; redirectUri: string };
export const IG_SCOPES = ["instagram_business_basic", "instagram_business_content_publish", "instagram_business_manage_comments", "instagram_business_manage_messages"];
export const IG_REFRESH_AFTER_DAYS = 50; // long-lived tokens last 60 days

export function igAuthUrl(app: IgApp, state: string): string {
  const q = new URLSearchParams({ enable_fb_login: "0", force_authentication: "1", client_id: app.appId, redirect_uri: app.redirectUri, response_type: "code", scope: IG_SCOPES.join(","), state });
  return `https://www.instagram.com/oauth/authorize?${q}`;
}

export async function completeInstagram(db: Db, app: IgApp, code: string, by: User, fetchFn: typeof fetch = fetch, now = new Date()): Promise<string> {
  requireRole(by, "admin");
  const body = new URLSearchParams({ client_id: app.appId, client_secret: app.appSecret, grant_type: "authorization_code", redirect_uri: app.redirectUri, code: code.replace(/#_$/, "") });
  const short = await json(await fetchFn("https://api.instagram.com/oauth/access_token", { method: "POST", body }), "Instagram login");
  const shortToken = (short.access_token ?? (short.data as { access_token?: string }[] | undefined)?.[0]?.access_token) as string;
  const long = await json(await fetchFn(`https://graph.instagram.com/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: app.appSecret, access_token: shortToken })}`), "Instagram token");
  const accessToken = long.access_token as string;
  const me = await json(await fetchFn(`${IG_API}/me?${new URLSearchParams({ fields: "user_id,username", access_token: accessToken })}`), "Instagram profile");
  saveAccount(db, {
    platform: "instagram", handle: (me.username as string) ?? null, status: "connected",
    token: { accessToken, userId: String(me.user_id ?? me.id), refreshedAt: now.toISOString(), expiresAt: new Date(now.getTime() + Number(long.expires_in ?? 5184000) * 1000).toISOString() },
  });
  logActivity(db, by.id, "connect.instagram", null, { handle: me.username }, now);
  return String(me.username ?? "");
}

/** Called from the scheduler; refreshes the long-lived token every 50 days. Returns true if refreshed. */
export async function refreshInstagramIfDue(db: Db, fetchFn: typeof fetch = fetch, now = new Date()): Promise<boolean> {
  const acc = getAccount(db, "instagram");
  if (!acc || acc.status !== "connected") return false;
  const tok = acc.token as { accessToken?: string; refreshedAt?: string };
  if (!tok.accessToken) return false; // connected through Zernio: Zernio keeps its own token fresh
  if (tok.refreshedAt && now.getTime() - Date.parse(tok.refreshedAt) < IG_REFRESH_AFTER_DAYS * 864e5) return false;
  const res = await fetchFn(`https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: tok.accessToken! })}`);
  const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !j.access_token) {
    if (res.status >= 400 && res.status < 500) setAccountStatus(db, "instagram", "reconnect_needed");
    return false;
  }
  saveAccount(db, { ...acc, token: { ...tok, accessToken: j.access_token, refreshedAt: now.toISOString(), expiresAt: new Date(now.getTime() + (j.expires_in ?? 5184000) * 1000).toISOString() } });
  return true;
}

/* ---------- X (OAuth 2.0 with PKCE) ---------- */
export type XApp = { clientId: string; clientSecret?: string; redirectUri: string };
export const X_SCOPES = "tweet.read tweet.write users.read media.write offline.access";

export function xAuthUrl(app: XApp, state: string, challenge: string): string {
  const q = new URLSearchParams({ response_type: "code", client_id: app.clientId, redirect_uri: app.redirectUri, scope: X_SCOPES, state, code_challenge: challenge, code_challenge_method: "S256" });
  return `https://x.com/i/oauth2/authorize?${q}`;
}

export async function completeX(db: Db, app: XApp, code: string, verifier: string, by: User, fetchFn: typeof fetch = fetch, now = new Date()): Promise<string> {
  requireRole(by, "admin");
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: app.redirectUri, code_verifier: verifier });
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (app.clientSecret) headers.authorization = `Basic ${Buffer.from(`${app.clientId}:${app.clientSecret}`).toString("base64")}`;
  else body.set("client_id", app.clientId);
  const t = await json(await fetchFn(`${X_API}/oauth2/token`, { method: "POST", headers, body }), "X login");
  const me = await json(await fetchFn(`${X_API}/users/me`, { headers: { authorization: `Bearer ${t.access_token}` } }), "X profile");
  const username = (me.data as { username?: string } | undefined)?.username ?? null;
  saveAccount(db, {
    platform: "x", handle: username, status: "connected",
    token: { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: t.expires_in ? new Date(now.getTime() + Number(t.expires_in) * 1000).toISOString() : undefined },
  });
  logActivity(db, by.id, "connect.x", null, { handle: username }, now);
  return username ?? "";
}

/* ---------- Zernio: Instagram + TikTok (decision 2026-11-30: no Meta developer app); Snapchat once Snap approves Zernio ---------- */
const ZERNIO_PLATFORMS: Platform[] = ["instagram", "tiktok", "snapchat"];
type ZAccount = { _id: string; platform: string; username?: string; displayName?: string; isActive?: boolean; needsReconnection?: boolean; permissions?: string[] };

/** How Instagram is linked in Zernio. "instagram" (Instagram login, instagram_business_* permissions) has no comment-like API;
 *  "facebook" (Instagram linked to a Facebook Page) can like comments. */
export const igLoginOf = (perms?: string[]): "instagram" | "facebook" => (perms ?? []).some((x) => x.startsWith("instagram_business_")) ? "instagram" : "facebook";
/** Liking Instagram comments works only through the Facebook link. Unknown (older saved connection) counts as Instagram login. */
export const igLikesOk = (db: Db) => (getAccount(db, "instagram")?.token as { igLogin?: string } | undefined)?.igLogin === "facebook";

/** Checks the key against Zernio first; saves it and the Instagram/TikTok/Snapchat account ids only if that works. */
export async function connectZernio(db: Db, apiKey: string, by: User, fetchFn: typeof fetch = fetch): Promise<{ connected: Platform[]; missing: Platform[] }> {
  requireRole(by, "admin");
  const j = await json(await fetchFn(`${ZERNIO_API}/accounts`, { headers: { authorization: `Bearer ${apiKey}` } }), "Zernio");
  const accounts = (j.accounts ?? []) as ZAccount[];
  setSetting(db, "zernio_api_key", apiKey);
  const connected: Platform[] = [], missing: Platform[] = [];
  for (const p of ZERNIO_PLATFORMS) {
    // Instagram may be connected twice while switching to the Facebook link: that one wins (it can like comments).
    const a = accounts.filter((x) => x.platform === p && x.isActive !== false)
      .sort((x, y) => (p === "instagram" ? Number(igLoginOf(y.permissions) === "facebook") - Number(igLoginOf(x.permissions) === "facebook") : 0))[0];
    if (!a) { missing.push(p); continue; }
    const existing = getAccount(db, p);
    if (existing && (existing.token as { accessToken?: string }).accessToken && existing.status === "connected") continue; // keep a working direct login
    if (existing && (existing.token as { via?: string }).via === "bundle" && existing.status === "connected") continue; // Snapchat linked through bundle.social
    // Reconnected (e.g. Instagram switched to the Facebook link): the inbox keeps working on older comments and chats.
    const oldId = (existing?.token as { accountId?: string } | undefined)?.accountId;
    if (oldId && oldId !== a._id) db.prepare("UPDATE inbox SET account_id=? WHERE platform=? AND account_id=?").run(a._id, p, oldId);
    saveAccount(db, { platform: p, handle: a.username ?? a.displayName ?? null, status: a.needsReconnection ? "reconnect_needed" : "connected",
      token: { accountId: a._id, via: "zernio", ...(p === "instagram" ? { igLogin: igLoginOf(a.permissions) } : {}) } });
    connected.push(p);
  }
  const wa = pickWhatsApp(accounts);
  setWaAccount(db, wa);
  logActivity(db, by.id, "connect.zernio", null, { connected, missing, whatsapp: !!wa });
  return { connected, missing };
}

/** Zernio's own sign-in for Instagram through a Facebook Page (loginMethod=facebook_login, docs.zernio.com/platforms/instagram).
 *  No ads permissions are asked for. Meta then asks which Page/Instagram to use, and Zernio sends the person back to `redirectUrl`. */
export async function instagramViaFacebookUrl(db: Db, apiKey: string, redirectUrl: string, by: User, fetchFn: typeof fetch = fetch): Promise<string> {
  requireRole(by, "admin");
  const accs = await json(await fetchFn(`${ZERNIO_API}/accounts`, { headers: { authorization: `Bearer ${apiKey}` } }), "Zernio");
  const pid = ((accs.accounts ?? []) as { profileId?: string | { _id?: string } }[]).map((a) => (typeof a.profileId === "string" ? a.profileId : a.profileId?._id)).find(Boolean);
  if (!pid) throw new ConnectError("Zernio: no profile found to add Instagram to");
  const q = new URLSearchParams({ profileId: pid, loginMethod: "facebook_login", redirect_url: redirectUrl, scopes: "posting,analytics,comments,messaging" });
  const j = await json(await fetchFn(`${ZERNIO_API}/connect/instagram?${q}`, { headers: { authorization: `Bearer ${apiKey}` } }), "Zernio");
  const url = (j.authUrl ?? j.url ?? (j.data as { authUrl?: string } | undefined)?.authUrl) as string | undefined;
  if (!url) throw new ConnectError("Zernio returned no sign-in link");
  return url;
}

export function disconnect(db: Db, platform: Platform, by: User): void {
  requireRole(by, "admin");
  db.prepare("DELETE FROM accounts WHERE platform=?").run(platform);
  logActivity(db, by.id, "connect.remove", null, { platform });
}

