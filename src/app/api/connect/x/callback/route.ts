import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { getCred, verifyState, completeX } from "@/lib/connect";
import { callbackUri, backToSettings, PKCE_COOKIE } from "@/lib/oauth-routes";

export async function GET(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return backToSettings(req, { error: "x_denied" });
  const st = verifyState(cfg.sessionSecret, q.get("state"), "x");
  const verifier = (await cookies()).get(PKCE_COOKIE)?.value;
  if (!st || st.userId !== u.id || !verifier) return backToSettings(req, { error: "bad_state" });
  let res: NextResponse;
  try {
    const handle = await completeX(db, { clientId: getCred(db, cfg, "x_client_id")!, clientSecret: getCred(db, cfg, "x_client_secret"), redirectUri: callbackUri("x")! }, String(q.get("code") ?? ""), verifier, u);
    res = backToSettings(req, { connected: "x", handle });
  } catch (e) {
    res = backToSettings(req, { error: "x_failed", detail: (e as Error).message.slice(0, 200) });
  }
  res.cookies.set(PKCE_COOKIE, "", { path: "/api/connect/x", maxAge: 0 });
  return res;
}
