import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { getCred, verifyState, completeInstagram } from "@/lib/connect";
import { callbackUri, backToSettings } from "@/lib/oauth-routes";

export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return backToSettings(req, { error: "instagram_denied" });
  const st = verifyState(cfg.sessionSecret, q.get("state"), "instagram");
  if (!st || st.userId !== u.id) return backToSettings(req, { error: "bad_state" });
  try {
    const handle = await completeInstagram(db, { appId: getCred(db, cfg, "ig_app_id")!, appSecret: getCred(db, cfg, "ig_app_secret")!, redirectUri: callbackUri("instagram")! }, String(q.get("code") ?? ""), u);
    return backToSettings(req, { connected: "instagram", handle });
  } catch (e) {
    return backToSettings(req, { error: "instagram_failed", detail: (e as Error).message.slice(0, 200) });
  }
}
