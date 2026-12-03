import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { setPins } from "@/lib/navprefs";

/** Save my sidebar: the pages I pinned, in order. */
export async function PUT(req: Request) {
  const b = await body<{ pins?: unknown }>(req);
  return route("viewer", (u) => ({ pins: setPins(runtime().db, u.id, b.pins) }));
}
