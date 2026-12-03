import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { bulkPosts } from "@/lib/repo";

/** Approve or delete several posts: { action, items: [{ id, version }] }. Answers how many went through and which didn't. */
export async function POST(req: Request) {
  const b = await body<{ action?: string; items?: { id: string; version: number }[] }>(req);
  return route("editor", (u) => {
    if (b.action !== "approve" && b.action !== "delete") throw new Error("bad action");
    return bulkPosts(runtime().db, b.action, Array.isArray(b.items) ? b.items : [], u);
  });
}
