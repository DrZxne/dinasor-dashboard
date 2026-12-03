import { NextResponse } from "next/server";
import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { updateAsset, deleteAsset } from "@/lib/publishing";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const b = await body<{ name?: string; tags?: string[] }>(req);
  return route("editor", (u) => updateAsset(runtime().db, id, { name: b.name, tags: Array.isArray(b.tags) ? b.tags.map(String) : undefined }, u));
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return route("editor", (u) => {
    const { db, cfg } = runtime();
    const r = deleteAsset(db, cfg.dataDir, id, u);
    // In use by a post that hasn't gone out: the client says so in the team's language.
    return r.waiting ? NextResponse.json({ error: "in_use", waiting: r.waiting }, { status: 409 }) : { ok: true };
  });
}
