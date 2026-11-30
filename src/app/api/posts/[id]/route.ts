import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse } from "@/lib/current";
import { getPost, updatePost, deletePost, approvePost, republish, markManualDone, type Platform, type PostKind } from "@/lib/repo";
import { listActivity } from "@/lib/activity";

type Ctx = { params: Promise<{ id: string }> };
const fail = (e: unknown) => {
  try { return errorResponse(e); } catch { return NextResponse.json({ error: "bad_request", message: (e as Error).message }, { status: 400 }); }
};

export async function GET(_req: Request, ctx: Ctx) {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const { db } = runtime();
  const post = getPost(db, id);
  if (!post) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ post, activity: listActivity(db, { subjectId: id, limit: 30 }) });
}

/** Edit caption / time / kind. `version` is what the editor loaded; 409 names who saved first. */
export async function PATCH(req: Request, ctx: Ctx) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as { caption?: string; scheduledAt?: string; kind?: PostKind; version?: number; mediaIds?: string[] };
  try {
    const patch = { caption: b.caption, kind: b.kind, scheduledAt: b.scheduledAt ? new Date(b.scheduledAt).toISOString() : undefined, mediaIds: Array.isArray(b.mediaIds) ? b.mediaIds.map(String) : undefined };
    return NextResponse.json({ post: updatePost(runtime().db, id, patch, Number(b.version), u) });
  } catch (e) { return fail(e); }
}

/** Actions: approve, publish_now, manual_done (with platform). */
export async function POST(req: Request, ctx: Ctx) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as { action?: string; version?: number; platform?: Platform };
  const { db } = runtime();
  try {
    if (b.action === "approve") return NextResponse.json({ post: approvePost(db, id, Number(b.version), u) });
    if (b.action === "publish_now") return NextResponse.json({ post: republish(db, id, u) });
    if (b.action === "manual_done" && b.platform) return NextResponse.json({ post: markManualDone(db, id, b.platform, u) });
    return NextResponse.json({ error: "bad_action" }, { status: 400 });
  } catch (e) { return fail(e); }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  try { deletePost(runtime().db, id, u); return NextResponse.json({ ok: true }); } catch (e) { return fail(e); }
}
