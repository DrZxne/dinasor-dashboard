import { route } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { deleteSaved } from "@/lib/engage";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return route("editor", (u) => deleteSaved(runtime().db, Number(id), u));
}
