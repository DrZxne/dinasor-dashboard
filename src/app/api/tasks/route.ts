import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { createTask, listTasks, type NewTask } from "@/lib/tasks";

export async function GET(req: Request) {
  const v = new URL(req.url).searchParams.get("view");
  return route("viewer", (u) => ({ tasks: listTasks(runtime().db, v === "done" ? "done" : v === "open" ? "open" : "mine", u.id) }));
}
export async function POST(req: Request) {
  const b = await body<NewTask>(req);
  return route("editor", (u) => ({ task: createTask(runtime().db, b, u) }));
}
