// Edge-safe (Web Crypto only): used by middleware.
const DAY = 864e5;
export const SESSION_COOKIE = "dino_session";
export const SESSION_DAYS = 30;

const enc = new TextEncoder();
const b64u = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export type SessionClaims = { userId: string; epoch: number };

/** Token: `userId.epoch.issuedAt.sig`. The epoch lets the server sign a person out everywhere (checked against the DB). */
export async function signSession(secret: string, who: SessionClaims, issuedAt: number = Date.now()): Promise<string> {
  const payload = `${who.userId}.${who.epoch}.${issuedAt}`;
  return `${payload}.${await hmac(secret, payload)}`;
}

/** Signature and age only (edge-safe). Route handlers must still check the person is active via `userFromSession`. */
export async function verifySession(secret: string, token: string | undefined, now: number = Date.now()): Promise<SessionClaims | null> {
  if (!token) return null;
  const m = /^([A-Za-z0-9_-]+)\.(\d+)\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(token);
  if (!m) return null;
  const [, userId, epoch, issuedAt, sig] = m;
  const expected = await hmac(secret, `${userId}.${epoch}.${issuedAt}`);
  if (expected.length !== sig.length) return null;
  let diff = 0; for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  const age = now - Number(issuedAt);
  return age >= 0 && age <= SESSION_DAYS * DAY ? { userId, epoch: Number(epoch) } : null;
}

const PUBLIC = [/^\/media\/[A-Za-z0-9_-]+(\.[a-z0-9]+)?$/, /^\/hooks\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/, /^\/login$/, /^\/api\/login$/, /^\/invite\/[A-Za-z0-9_-]+$/, /^\/api\/invite\/[A-Za-z0-9_-]+$/,
  /^\/manifest\.webmanifest$/, /^\/icons\/[A-Za-z0-9_.-]+$/, /^\/fonts\/[A-Za-z0-9_.-]+$/, /^\/brand\/[A-Za-z0-9_.-]+$/, /^\/sw\.js$/];
export function isPublicPath(pathname: string): boolean {
  if (pathname.includes("..")) return false;
  return PUBLIC.some((r) => r.test(pathname));
}

/**
 * Absolute URL for a redirect, built from where the browser actually is. Behind Tailscale serve the app
 * only sees 127.0.0.1, so prefer the forwarded/Host headers, then PRIVATE_BASE_URL, then the request URL.
 */
export function absoluteUrl(req: Request, path: string): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host && !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) {
    const proto = h.get("x-forwarded-proto") ?? (host.includes(".ts.net") ? "https" : "http");
    return `${proto}://${host}${path}`;
  }
  const base = process.env.PRIVATE_BASE_URL;
  return base ? `${base.replace(/\/$/, "")}${path}` : new URL(path, req.url).toString();
}
