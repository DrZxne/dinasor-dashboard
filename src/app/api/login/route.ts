import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { login } from "@/lib/users";
import { setSessionCookie } from "@/lib/current";

const fails = new Map<string, number[]>(); // per name, so one person's typos never lock out the team
export async function POST(req: Request) {
  const { db } = runtime();
  const { name, pin } = (await req.json().catch(() => ({}))) as { name?: string; pin?: string };
  const key = String(name ?? "").trim().toLowerCase();
  const now = Date.now();
  const recent = (fails.get(key) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 5) return NextResponse.json({ error: "too_many_attempts" }, { status: 429 });
  const u = login(db, String(name ?? ""), String(pin ?? ""));
  if (!u) { fails.set(key, [...recent, now]); return NextResponse.json({ error: "wrong_login" }, { status: 401 }); }
  fails.delete(key);
  return setSessionCookie(NextResponse.json({ ok: true, user: { name: u.name, role: u.role } }), u);
}
