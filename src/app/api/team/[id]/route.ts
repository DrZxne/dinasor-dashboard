import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse, inviteUrl, inviteBase } from "@/lib/current";
import { setRole, setStatus, reinvite, type Role } from "@/lib/users";

type Ctx = { params: Promise<{ id: string }> };

/** Change role and/or enable/disable. Disabling signs the person out everywhere. */
export async function PATCH(req: Request, ctx: Ctx) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { role?: Role; status?: "active" | "disabled" };
  try {
    const { db } = runtime();
    let user = null;
    if (body.role) user = setRole(db, id, body.role, u);
    if (body.status) user = setStatus(db, id, body.status, u);
    return NextResponse.json({ user });
  } catch (e) { return errorResponse(e); }
}

/** New invite link (forgot PIN, new phone, or the first link expired). */
export async function POST(req: Request, ctx: Ctx) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  try {
    return NextResponse.json({ inviteUrl: inviteUrl(inviteBase(req), reinvite(runtime().db, id, u)) });
  } catch (e) { return errorResponse(e); }
}
