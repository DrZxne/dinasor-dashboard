import crypto from "node:crypto";
import type { Db } from "./db";
import { hashPin, verifyPin, type SessionClaims } from "./auth";
import { logActivity } from "./activity";

export type Role = "admin" | "editor" | "viewer";
export type UserStatus = "invited" | "active" | "disabled";
export type User = { id: string; name: string; role: Role; status: UserStatus; epoch: number; createdAt: string };

export const INVITE_HOURS = 24;
const RANK: Record<Role, number> = { viewer: 0, editor: 1, admin: 2 };
const ROLES = new Set<Role>(["admin", "editor", "viewer"]);

export type TeamErrorCode = "forbidden" | "last_admin" | "name_taken" | "invalid_name" | "invalid_role" | "invalid_invite" | "invalid_pin" | "not_found";
const MESSAGES: Record<TeamErrorCode, string> = {
  forbidden: "You don't have permission to do this",
  last_admin: "There must always be at least one active admin",
  name_taken: "Someone already has this name",
  invalid_name: "Name must be 1–40 characters",
  invalid_role: "Unknown role",
  invalid_invite: "This invite link is invalid, used or expired; ask an admin for a new one",
  invalid_pin: "PIN must be 4–8 digits",
  not_found: "Person not found",
};
export class TeamError extends Error {
  constructor(public code: TeamErrorCode) { super(MESSAGES[code]); }
}

type Row = { id: string; name: string; role: Role; status: UserStatus; epoch: number; created_at: string; pin_hash: string | null };
const toUser = (r: Row): User => ({ id: r.id, name: r.name, role: r.role, status: r.status, epoch: r.epoch, createdAt: r.created_at });
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const cleanName = (n: string) => {
  const name = String(n ?? "").trim().replace(/\s+/g, " ");
  if (!name || [...name].length > 40) throw new TeamError("invalid_name");
  return name;
};
const checkPin = (pin: string) => { if (!/^\d{4,8}$/.test(String(pin))) throw new TeamError("invalid_pin"); };

export const can = (u: Pick<User, "role" | "status"> | null | undefined, min: Role) => !!u && u.status === "active" && RANK[u.role] >= RANK[min];
export function requireRole(u: Pick<User, "role" | "status"> | null | undefined, min: Role): void { if (!can(u, min)) throw new TeamError("forbidden"); }

export function getUser(db: Db, id: string): User | null {
  const r = db.prepare("SELECT * FROM users WHERE id=?").get(id) as Row | undefined;
  return r ? toUser(r) : null;
}
export function listUsers(db: Db): User[] {
  return (db.prepare("SELECT * FROM users ORDER BY CASE status WHEN 'disabled' THEN 1 ELSE 0 END, name").all() as Row[]).map(toUser);
}
const activeAdmins = (db: Db, exceptId: string) =>
  (db.prepare("SELECT COUNT(*) n FROM users WHERE role='admin' AND status='active' AND id<>?").get(exceptId) as { n: number }).n;

function newInvite(db: Db, userId: string, now: Date): string {
  const code = crypto.randomBytes(18).toString("base64url");
  db.prepare("UPDATE invites SET used_at=? WHERE user_id=? AND used_at IS NULL").run(now.toISOString(), userId); // one live invite per person
  db.prepare("INSERT INTO invites(code_hash,user_id,expires_at) VALUES(?,?,?)").run(sha(code), userId, new Date(now.getTime() + INVITE_HOURS * 3600_000).toISOString());
  return code;
}

/** Admin adds a person. Returns a one-time invite code (only its hash is stored) for the link `/invite/<code>`. */
export function createUser(db: Db, input: { name: string; role: Role }, by: User, now = new Date()): { user: User; inviteCode: string } {
  requireRole(by, "admin");
  const name = cleanName(input.name);
  if (!ROLES.has(input.role)) throw new TeamError("invalid_role");
  if (db.prepare("SELECT 1 FROM users WHERE name=?").get(name)) throw new TeamError("name_taken");
  const id = crypto.randomBytes(9).toString("base64url");
  db.prepare("INSERT INTO users(id,name,role,status,epoch,created_at,created_by) VALUES(?,?,?,'invited',1,?,?)").run(id, name, input.role, now.toISOString(), by.id);
  const inviteCode = newInvite(db, id, now);
  logActivity(db, by.id, "team.add", { type: "user", id }, { name, role: input.role }, now);
  return { user: getUser(db, id)!, inviteCode };
}

/** New link for someone who forgot their PIN or never finished. Their old sessions end when they set the new PIN. */
export function reinvite(db: Db, userId: string, by: User, now = new Date()): string {
  requireRole(by, "admin");
  if (!getUser(db, userId)) throw new TeamError("not_found");
  logActivity(db, by.id, "team.reinvite", { type: "user", id: userId }, undefined, now);
  return newInvite(db, userId, now);
}

/** The invited person sets their PIN. Single use, 24 h. Signs out any older sessions of this person. */
export function acceptInvite(db: Db, code: string, pin: string, now = new Date()): User {
  checkPin(pin);
  const inv = db.prepare("SELECT * FROM invites WHERE code_hash=?").get(sha(String(code))) as { user_id: string; expires_at: string; used_at: string | null } | undefined;
  if (!inv || inv.used_at || inv.expires_at <= now.toISOString()) throw new TeamError("invalid_invite");
  const u = getUser(db, inv.user_id);
  if (!u || u.status === "disabled") throw new TeamError("invalid_invite");
  db.prepare("UPDATE invites SET used_at=? WHERE code_hash=?").run(now.toISOString(), sha(String(code)));
  db.prepare("UPDATE users SET pin_hash=?, status='active', epoch=epoch+1 WHERE id=?").run(hashPin(String(pin)), u.id);
  logActivity(db, u.id, "team.join", { type: "user", id: u.id }, undefined, now);
  return getUser(db, u.id)!;
}

export function login(db: Db, name: string, pin: string): User | null {
  const r = db.prepare("SELECT * FROM users WHERE name=?").get(String(name ?? "").trim()) as Row | undefined;
  if (!r || r.status !== "active" || !r.pin_hash || !verifyPin(String(pin ?? ""), r.pin_hash)) return null;
  return toUser(r);
}

/** The signed-in person for a verified session, or null if disabled or signed out everywhere since. */
export function userFromSession(db: Db, s: SessionClaims | null): User | null {
  if (!s) return null;
  const u = getUser(db, s.userId);
  return u && u.status === "active" && u.epoch === s.epoch ? u : null;
}

export function setRole(db: Db, userId: string, role: Role, by: User): User {
  requireRole(by, "admin");
  if (!ROLES.has(role)) throw new TeamError("invalid_role");
  const u = getUser(db, userId);
  if (!u) throw new TeamError("not_found");
  if (u.role === "admin" && role !== "admin" && u.status === "active" && activeAdmins(db, u.id) === 0) throw new TeamError("last_admin");
  db.prepare("UPDATE users SET role=? WHERE id=?").run(role, userId);
  logActivity(db, by.id, "team.role", { type: "user", id: userId }, { from: u.role, to: role });
  return getUser(db, userId)!;
}

/** Disabling signs the person out on every device at once (epoch bump). History stays. */
export function setStatus(db: Db, userId: string, status: "active" | "disabled", by: User): User {
  requireRole(by, "admin");
  const u = getUser(db, userId);
  if (!u) throw new TeamError("not_found");
  if (status === "disabled" && u.role === "admin" && u.status === "active" && activeAdmins(db, u.id) === 0) throw new TeamError("last_admin");
  const row = db.prepare("SELECT pin_hash FROM users WHERE id=?").get(userId) as { pin_hash: string | null };
  const next = status === "active" && !row.pin_hash ? "invited" : status;
  db.prepare("UPDATE users SET status=?, epoch=epoch+1 WHERE id=?").run(next, userId);
  logActivity(db, by.id, status === "disabled" ? "team.disable" : "team.enable", { type: "user", id: userId });
  return getUser(db, userId)!;
}

/** Setup and recovery (run on the PC): creates an admin, or resets an existing person's PIN and makes them an active admin. */
export function createAdmin(db: Db, name: string, pin: string): User {
  const clean = cleanName(name);
  checkPin(pin);
  const existing = db.prepare("SELECT id FROM users WHERE name=?").get(clean) as { id: string } | undefined;
  const id = existing?.id ?? crypto.randomBytes(9).toString("base64url");
  if (existing) db.prepare("UPDATE users SET role='admin', status='active', pin_hash=?, epoch=epoch+1 WHERE id=?").run(hashPin(pin), id);
  else db.prepare("INSERT INTO users(id,name,role,pin_hash,status,epoch,created_at) VALUES(?,?,'admin',?,'active',1,?)").run(id, clean, hashPin(pin), new Date().toISOString());
  logActivity(db, null, existing ? "team.recover_admin" : "team.first_admin", { type: "user", id }, { name: clean });
  return getUser(db, id)!;
}
