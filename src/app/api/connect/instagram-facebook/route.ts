import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { absoluteUrl } from "@/lib/session";
import { backToSettings } from "@/lib/oauth-routes";
import { getCred, instagramViaFacebookUrl } from "@/lib/connect";

/** Admin taps "Link through Facebook" on the Instagram row → Meta's sign-in (through Zernio) → back to /callback. */
export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const key = getCred(db, cfg, "zernio_api_key");
  if (!key) return backToSettings(req, { error: "instagram_failed", detail: "Add the Zernio key first" });
  const back = `${cfg.privateBaseUrl ?? absoluteUrl(req, "").replace(/\/$/, "")}/api/connect/instagram-facebook/callback`;
  try { return NextResponse.redirect(await instagramViaFacebookUrl(db, key, back, u), 303); }
  catch (e) { return backToSettings(req, { error: "instagram_failed", detail: (e as Error).message }); }
}
