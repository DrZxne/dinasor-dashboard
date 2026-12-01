import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { absoluteUrl } from "@/lib/session";
import { backToSettings } from "@/lib/oauth-routes";
import { snapchatConnectUrl } from "@/lib/bundle";

/** Admin taps "Connect Snapchat" → Snapchat's own login (through bundle.social) → back to /callback. */
export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const back = `${cfg.privateBaseUrl ?? absoluteUrl(req, "").replace(/\/$/, "")}/api/connect/bundle/callback`;
  try { return NextResponse.redirect(await snapchatConnectUrl(db, back, u), 303); }
  catch (e) { return backToSettings(req, { error: "snapchat_failed", detail: (e as Error).message }); }
}
