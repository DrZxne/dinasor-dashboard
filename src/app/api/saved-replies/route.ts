import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { listSaved, addSaved } from "@/lib/engage";

export const GET = () => route("viewer", () => ({ replies: listSaved(runtime().db) }));
export async function POST(req: Request) {
  const b = await body<{ title?: string; body?: string }>(req);
  return route("editor", (u) => ({ reply: addSaved(runtime().db, String(b.title ?? ""), String(b.body ?? ""), u) }));
}
