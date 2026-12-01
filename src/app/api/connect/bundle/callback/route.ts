import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { backToSettings } from "@/lib/oauth-routes";
import { logActivity } from "@/lib/activity";
import { refreshSnapchat } from "@/lib/bundle";

/** Back from Snapchat: ask bundle.social which account was linked and save it. */
export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db } = runtime();
  try {
    const handle = await refreshSnapchat(db);
    if (!handle) return backToSettings(req, { error: "snapchat_failed", detail: "No Snapchat account was linked. Try again." });
    logActivity(db, u.id, "connect.snapchat", null, { via: "bundle" });
    return backToSettings(req, { connected: "snapchat", handle });
  } catch (e) { return backToSettings(req, { error: "snapchat_failed", detail: (e as Error).message }); }
}
