import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { updateAsset } from "@/lib/publishing";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const b = await body<{ name?: string; tags?: string[] }>(req);
  return route("editor", (u) => updateAsset(runtime().db, id, { name: b.name, tags: Array.isArray(b.tags) ? b.tags.map(String) : undefined }, u));
}
