import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";
import { runtime } from "@/lib/runtime";
import { setSetting } from "@/lib/repo";
import { logActivity } from "@/lib/activity";
import { postSlack } from "@/lib/notify";

const KEYS = ["slack_webhook", "info_sheet", "auto_send", "backup_dir"] as const;

/** Admin settings beyond app keys. A new Slack webhook gets a test message first. */
export async function POST(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const { db } = runtime();
  try {
    if (typeof b.slack_webhook === "string" && b.slack_webhook.trim()) await postSlack(b.slack_webhook.trim(), "✅ Dinasor dashboard is connected to this channel.");
    const changed: string[] = [];
    for (const k of KEYS) if (typeof b[k] === "string") { setSetting(db, k, (b[k] as string).trim() || null); changed.push(k); }
    if (changed.length) logActivity(db, u.id, "settings.update", null, { changed });
    return NextResponse.json({ changed });
  } catch (e) { return NextResponse.json({ error: "bad", message: (e as Error).message }, { status: 400 }); }
}
