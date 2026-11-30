import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { getCred, signState, xAuthUrl, pkce } from "@/lib/connect";
import { callbackUri, backToSettings, PKCE_COOKIE } from "@/lib/oauth-routes";

/** Admin taps "Connect X" → X's own login page. The PKCE verifier waits in a short httpOnly cookie. */
export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const clientId = getCred(db, cfg, "x_client_id"), redirectUri = callbackUri("x");
  if (!clientId || !redirectUri) return backToSettings(req, { error: "x_app_missing" });
  const { verifier, challenge } = pkce();
  const state = signState(cfg.sessionSecret, { platform: "x", userId: u.id, nonce: crypto.randomBytes(8).toString("base64url") });
  const res = NextResponse.redirect(xAuthUrl({ clientId, redirectUri }, state, challenge), 303);
  res.cookies.set(PKCE_COOKIE, verifier, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/connect/x", maxAge: 600 });
  return res;
}
