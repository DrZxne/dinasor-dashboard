import { NextResponse } from "next/server";
import { requireUser, errorResponse } from "./current";
import type { Role, User } from "./users";

/** Route helper: signs in at `min` role, turns thrown errors into readable 400s. */
export async function route(min: Role, fn: (u: User) => Promise<unknown> | unknown): Promise<NextResponse> {
  const u = await requireUser(min);
  if (u instanceof NextResponse) return u;
  try {
    const out = await fn(u);
    return out instanceof NextResponse ? out : NextResponse.json(out ?? { ok: true });
  } catch (e) {
    try { return errorResponse(e); } catch { return NextResponse.json({ error: "bad_request", message: (e as Error).message }, { status: 400 }); }
  }
}
export const body = async <T = Record<string, unknown>>(req: Request) => (await req.json().catch(() => ({}))) as T;
