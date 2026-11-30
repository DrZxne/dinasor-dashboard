import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse, inviteUrl, inviteBase } from "@/lib/current";
import { listUsers, createUser, type Role } from "@/lib/users";

/** Everyone signed in can see who is on the team (names and roles); only admins change it. */
export async function GET() {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  return NextResponse.json({ users: listUsers(runtime().db) });
}

/** Add a person; returns a one-time invite link (24 h) to send them. */
export async function POST(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { name, role } = (await req.json().catch(() => ({}))) as { name?: string; role?: Role };
  try {
    const { user, inviteCode } = createUser(runtime().db, { name: String(name ?? ""), role: role as Role }, u);
    return NextResponse.json({ user, inviteUrl: inviteUrl(inviteBase(req), inviteCode) }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
