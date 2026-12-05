import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { login } from "@/lib/users";
import { setSessionCookie } from "@/lib/current";
import { logActivity } from "@/lib/activity";
import { notifyAll } from "@/lib/notify";
import { checkLogin, failLogin, passLogin } from "@/lib/login-guard";

export async function POST(req: Request) {
  const { db } = runtime();
  const { name, pin } = (await req.json().catch(() => ({}))) as { name?: string; pin?: string };
  const key = String(name ?? "").trim().toLowerCase().slice(0, 60);
  const from = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const v = checkLogin(key);
  if (!v.ok) return NextResponse.json({ error: "too_many_attempts", retryAfterSec: v.retryAfterSec }, { status: 429, headers: { "retry-after": String(v.retryAfterSec) } });
  const u = login(db, String(name ?? ""), String(pin ?? ""));
  if (!u) {
    const lockedNow = failLogin(key);
    logActivity(db, null, "login.failed", null, { name: key, from });
    if (lockedNow) {
      logActivity(db, null, "login.locked", null, { name: key, from });
      await notifyAll(db, { title: "ديناصور · تنبيه أمني", body: `10 محاولات دخول خاطئة باسم «${key}». أُقفل الاسم ساعة.`, url: "/activity", tag: "security" }).catch(() => 0);
    }
    return NextResponse.json({ error: "wrong_login" }, { status: 401 });
  }
  passLogin(key);
  logActivity(db, u.id, "login", null, { from });
  return setSessionCookie(NextResponse.json({ ok: true, user: { name: u.name, role: u.role } }), u);
}
