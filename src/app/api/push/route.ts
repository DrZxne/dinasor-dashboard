import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";
import { runtime } from "@/lib/runtime";
import { vapidKeys, saveSubscription, notifyAll } from "@/lib/notify";

export async function GET() {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  return NextResponse.json({ publicKey: vapidKeys(runtime().db).publicKey });
}

/** Save this device for notifications; { test: true } sends a test notification. */
export async function POST(req: Request) {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  const b = (await req.json().catch(() => ({}))) as { subscription?: { endpoint: string }; test?: boolean };
  const { db } = runtime();
  if (b.subscription?.endpoint) saveSubscription(db, u.id, b.subscription);
  if (b.test) await notifyAll(db, { title: "ديناصور", body: "الإشعارات تعمل ✓", url: "/" });
  return NextResponse.json({ ok: true });
}
