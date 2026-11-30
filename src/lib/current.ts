import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { runtime } from "./runtime";
import { verifySession, signSession, SESSION_COOKIE, SESSION_DAYS } from "./session";
import { userFromSession, TeamError, can, type User, type Role } from "./users";
import { StaleVersionError, EvergreenError } from "./repo";
import { ConnectError } from "./connect";

/** The signed-in, active person for this request (route handlers and server components). */
export async function currentUser(): Promise<User | null> {
  const { db, cfg } = runtime();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return userFromSession(db, await verifySession(cfg.sessionSecret, token));
}

/** Returns the person, or a 401/403 response to send back as-is. */
export async function requireUser(min: Role = "viewer"): Promise<User | NextResponse> {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!can(u, min)) return NextResponse.json({ error: "forbidden", message: "You don't have permission to do this" }, { status: 403 });
  return u;
}

export async function setSessionCookie(res: NextResponse, u: User): Promise<NextResponse> {
  const { cfg } = runtime();
  res.cookies.set(SESSION_COOKIE, await signSession(cfg.sessionSecret, { userId: u.id, epoch: u.epoch }),
    { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400 });
  return res;
}

export const inviteUrl = (base: string, code: string) => `${base.replace(/\/$/, "")}/invite/${code}`;
/** Invite links use the private tailnet URL when configured, else the address the admin is using. */
export const inviteBase = (req: Request) => runtime().cfg.privateBaseUrl ?? new URL(req.url).origin;

const TEAM_STATUS: Record<string, number> = { forbidden: 403, last_admin: 409, name_taken: 409, not_found: 404 };
/** Maps domain errors to JSON responses; rethrows anything unexpected. */
export function errorResponse(e: unknown): NextResponse {
  if (e instanceof TeamError) return NextResponse.json({ error: e.code, message: e.message }, { status: TEAM_STATUS[e.code] ?? 400 });
  if (e instanceof StaleVersionError) return NextResponse.json({ error: "stale", message: e.message, byName: e.byName }, { status: 409 });
  if (e instanceof ConnectError) return NextResponse.json({ error: "connect_failed", message: e.message }, { status: 400 });
  if (e instanceof EvergreenError) return NextResponse.json({ error: "evergreen", message: e.message, issues: e.issues }, { status: 422 });
  throw e;
}
