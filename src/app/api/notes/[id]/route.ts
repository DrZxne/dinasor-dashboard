import { route } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { deleteNote } from "@/lib/publishing";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return route("editor", (u) => deleteNote(runtime().db, Number(id), u));
}
