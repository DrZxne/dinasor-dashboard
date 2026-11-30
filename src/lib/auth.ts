import crypto from "node:crypto";
export { signSession, verifySession, isPublicPath, SESSION_COOKIE, SESSION_DAYS, type SessionClaims } from "./session";

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(pin, salt, 32).toString("hex")}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash || hash.length !== 64) return false;
  const got = crypto.scryptSync(pin, salt, 32);
  return crypto.timingSafeEqual(got, Buffer.from(hash, "hex"));
}
