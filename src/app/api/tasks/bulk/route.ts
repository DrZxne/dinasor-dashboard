import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { bulkTasks } from "@/lib/tasks";

/** Mark done, reopen or delete several tasks: { action, ids }. */
export async function POST(req: Request) {
  const b = await body<{ action?: string; ids?: number[] }>(req);
  return route("editor", (u) => {
    if (b.action !== "done" && b.action !== "open" && b.action !== "delete") throw new Error("bad action");
    return { changed: bulkTasks(runtime().db, b.action, Array.isArray(b.ids) ? b.ids : [], u) };
  });
}
