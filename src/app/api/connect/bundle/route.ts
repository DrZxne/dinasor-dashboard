import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse } from "@/lib/current";
import { getSetting } from "@/lib/repo";
import { connectBundle } from "@/lib/bundle";

/** Paste the bundle.social key (or reuse the saved one) → checks it, picks the team, picks up a linked Snapchat. */
export async function POST(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db } = runtime();
  const { apiKey } = (await req.json().catch(() => ({}))) as { apiKey?: string };
  const key = apiKey?.trim() || getSetting(db, "bundle_api_key");
  if (!key) return NextResponse.json({ error: "missing_key", message: "Paste the bundle.social API key first" }, { status: 400 });
  try { return NextResponse.json(await connectBundle(db, key, u)); } catch (e) { return errorResponse(e); }
}
