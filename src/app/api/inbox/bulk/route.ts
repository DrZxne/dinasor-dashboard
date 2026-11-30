import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { assign, complete } from "@/lib/engage";

/** { ids, action: "complete" | "assign", userId? } */
export async function POST(req: Request) {
  const b = await body<{ ids?: string[]; action?: string; userId?: string | null }>(req);
  return route("editor", (u) => {
    const ids = (b.ids ?? []).map(String).slice(0, 500);
    if (b.action === "complete") return { done: complete(runtime().db, ids, u) };
    if (b.action === "assign") { assign(runtime().db, ids, b.userId || null, u); return { ok: true }; }
    throw new Error("Unknown action");
  });
}
