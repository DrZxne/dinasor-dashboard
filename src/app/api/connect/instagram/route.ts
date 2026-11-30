import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { getCred, signState, igAuthUrl } from "@/lib/connect";
import { callbackUri, backToSettings } from "@/lib/oauth-routes";

/** Admin taps "Connect Instagram" → Instagram's own login page. */
export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const appId = getCred(db, cfg, "ig_app_id"), appSecret = getCred(db, cfg, "ig_app_secret"), redirectUri = callbackUri("instagram");
  if (!appId || !appSecret || !redirectUri) return backToSettings(req, { error: "instagram_app_missing" });
  const state = signState(cfg.sessionSecret, { platform: "instagram", userId: u.id, nonce: crypto.randomBytes(8).toString("base64url") });
  return NextResponse.redirect(igAuthUrl({ appId, appSecret, redirectUri }, state), 303);
}
