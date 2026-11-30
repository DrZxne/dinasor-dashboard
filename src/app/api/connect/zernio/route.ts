import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse } from "@/lib/current";
import { getCred, connectZernio } from "@/lib/connect";

/** Paste a key (or reuse the saved one) → checks it with Zernio → saves TikTok/Snapchat account ids. */
export async function POST(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  const { apiKey } = (await req.json().catch(() => ({}))) as { apiKey?: string };
  const key = apiKey?.trim() || getCred(db, cfg, "zernio_api_key");
  if (!key) return NextResponse.json({ error: "missing_key", message: "Paste the Zernio API key first" }, { status: 400 });
  try { return NextResponse.json(await connectZernio(db, key, u)); } catch (e) { return errorResponse(e); }
}
