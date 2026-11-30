import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse } from "@/lib/current";
import { setCampaign } from "@/lib/publishing";
import { createPost, approvePost, listPostsBetween, type NewPost, type Platform, type PostKind } from "@/lib/repo";

const KINDS: PostKind[] = ["post", "story", "reel", "video"];
const PLATFORMS: Platform[] = ["instagram", "x", "tiktok", "snapchat"];

export async function GET(req: Request) {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  const q = new URL(req.url).searchParams;
  const from = q.get("from") ?? new Date(Date.now() - 7 * 864e5).toISOString();
  const to = q.get("to") ?? new Date(Date.now() + 30 * 864e5).toISOString();
  return NextResponse.json({ posts: listPostsBetween(runtime().db, from, to) });
}

/** Create a draft; `approve: true` also schedules it (blocked by the evergreen rule). */
export async function POST(req: Request) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const b = (await req.json().catch(() => ({}))) as Partial<NewPost> & { approve?: boolean; campaignId?: number | null };
  if (!b.kind || !KINDS.includes(b.kind)) return NextResponse.json({ error: "bad_kind" }, { status: 400 });
  const platforms = (b.platforms ?? []).filter((p) => PLATFORMS.includes(p));
  if (!platforms.length) return NextResponse.json({ error: "no_platforms", message: "Choose at least one platform" }, { status: 400 });
  if (!b.scheduledAt || Number.isNaN(Date.parse(b.scheduledAt))) return NextResponse.json({ error: "bad_time" }, { status: 400 });
  const { db } = runtime();
  try {
    let post = createPost(db, { kind: b.kind, caption: String(b.caption ?? ""), scheduledAt: new Date(b.scheduledAt).toISOString(), platforms, mediaIds: (b.mediaIds ?? []).map(String) }, u);
    if (b.campaignId) setCampaign(db, { postId: post.id }, Number(b.campaignId), u);
    if (b.approve) post = approvePost(db, post.id, post.version, u);
    return NextResponse.json({ post }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
