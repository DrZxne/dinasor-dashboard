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

export async function signSession(secret: string, issuedAt: number = Date.now()): Promise<string> {
  const payload = String(issuedAt);
  return `${payload}.${await hmac(secret, payload)}`;
}

export async function verifySession(secret: string, token: string | undefined, now: number = Date.now()): Promise<boolean> {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !/^\d+$/.test(payload)) return false;
  const expected = await hmac(secret, payload);
  if (expected.length !== sig.length) return false;
  let diff = 0; for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return false;
  const age = now - Number(payload);
  return age >= 0 && age <= SESSION_DAYS * DAY;
}

const PUBLIC = [/^\/media\/[A-Za-z0-9_-]+(\.[a-z0-9]+)?$/, /^\/hooks\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/, /^\/login$/, /^\/api\/login$/,
  /^\/manifest\.webmanifest$/, /^\/icons\/[A-Za-z0-9_.-]+$/, /^\/fonts\/[A-Za-z0-9_.-]+$/];
export function isPublicPath(pathname: string): boolean {
  if (pathname.includes("..")) return false;
  return PUBLIC.some((r) => r.test(pathname));
}
