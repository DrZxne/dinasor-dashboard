import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { acceptInvite } from "@/lib/users";
import { setSessionCookie, errorResponse } from "@/lib/current";

let recent: number[] = []; // invite codes are 144-bit random; this only slows down noise
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const now = Date.now();
  recent = recent.filter((t) => now - t < 60_000);
  if (recent.length >= 20) return NextResponse.json({ error: "too_many_attempts" }, { status: 429 });
  recent.push(now);
  const { code } = await ctx.params;
  const { pin } = (await req.json().catch(() => ({}))) as { pin?: string };
  try {
    const u = acceptInvite(runtime().db, code, String(pin ?? ""));
    return setSessionCookie(NextResponse.json({ ok: true, user: { name: u.name, role: u.role } }), u);
  } catch (e) { return errorResponse(e); }
}
