import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { backToSettings } from "@/lib/oauth-routes";
import { getCred, connectZernio, igLikesOk } from "@/lib/connect";

/** Back from Meta: pick up the Facebook-linked Instagram (it wins over the Instagram-login one) and move the inbox to it. */
export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const key = getCred(db, cfg, "zernio_api_key");
  if (!key) return backToSettings(req, { error: "instagram_failed", detail: "Add the Zernio key first" });
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return backToSettings(req, { error: "instagram_failed", detail: q.get("error_description") ?? q.get("error") ?? "" });
  try {
    await connectZernio(db, key, u);
    if (!igLikesOk(db)) return backToSettings(req, { error: "instagram_failed", detail: "Instagram is still linked with Instagram login. Pick the Facebook Page that is linked to @dinasorapp." });
    return backToSettings(req, { connected: "instagram", handle: "Instagram (Facebook)" });
  } catch (e) { return backToSettings(req, { error: "instagram_failed", detail: (e as Error).message }); }
}
