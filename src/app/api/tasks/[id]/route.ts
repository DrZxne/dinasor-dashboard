import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { updateTask, deleteTask } from "@/lib/tasks";

type Ctx = { params: Promise<{ id: string }> };
export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const b = await body<{ title?: string; note?: string; assignee?: string | null; due?: string | null; status?: "open" | "done" }>(req);
  return route("editor", (u) => ({ task: updateTask(runtime().db, Number(id), b, u) }));
}
export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return route("editor", (u) => deleteTask(runtime().db, Number(id), u));
}
