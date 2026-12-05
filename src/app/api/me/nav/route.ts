import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { setPins, getMore } from "@/lib/navprefs";

/** Save my sidebar: the pages up front in order, and (optionally) the order under "More". */
export async function PUT(req: Request) {
  const b = await body<{ pins?: unknown; more?: unknown }>(req);
  return route("viewer", (u) => {
    const { db } = runtime();
    const pins = setPins(db, u.id, b.pins, b.more);
    return { pins, more: getMore(db, u.id, pins) };
  });
}
