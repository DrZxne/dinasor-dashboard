import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { verifyPin, signSession, SESSION_COOKIE, SESSION_DAYS } from "@/lib/auth";

let fails: number[] = [];
export async function POST(req: Request) {
  const { cfg } = runtime();
  const now = Date.now();
  fails = fails.filter((t) => now - t < 60_000);
  if (fails.length >= 5) return NextResponse.json({ error: "too_many_attempts" }, { status: 429 });
  const { pin } = (await req.json().catch(() => ({}))) as { pin?: string };
  if (!pin || !verifyPin(String(pin), cfg.pinHash)) { fails.push(now); return NextResponse.json({ error: "wrong_pin" }, { status: 401 }); }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession(cfg.sessionSecret), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86400 });
  return res;
}
