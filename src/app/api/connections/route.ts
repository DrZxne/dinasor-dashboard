import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse } from "@/lib/current";
import { getAccount, type Platform } from "@/lib/repo";
import { getCred, disconnect, CRED_KEYS } from "@/lib/connect";
import { callbackUri } from "@/lib/oauth-routes";

const PLATFORMS: Platform[] = ["instagram", "x", "tiktok", "snapchat"];

/** Connection health for everyone; which app keys are set (never their values) for admins. */
export async function GET() {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const accounts = PLATFORMS.map((p) => {
    const a = getAccount(db, p);
    return { platform: p, status: a?.status ?? "not_connected", handle: a?.handle ?? null };
  });
  const keys = u.role === "admin" ? Object.fromEntries(CRED_KEYS.map((k) => [k, !!getCred(db, cfg, k)])) : undefined;
  return NextResponse.json({ accounts, keys, redirectUris: { instagram: callbackUri("instagram"), x: callbackUri("x") } });
}

export async function DELETE(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const p = new URL(req.url).searchParams.get("platform") as Platform;
  if (!PLATFORMS.includes(p)) return NextResponse.json({ error: "bad_platform" }, { status: 400 });
  try { disconnect(runtime().db, p, u); return NextResponse.json({ ok: true }); } catch (e) { return errorResponse(e); }
}
