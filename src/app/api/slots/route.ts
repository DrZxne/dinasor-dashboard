import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { getSlots, saveSlots } from "@/lib/slots";
import { logActivity } from "@/lib/activity";

/** The team's saved posting times (weekday + hour). */
export async function GET() {
  return route("viewer", () => ({ slots: getSlots(runtime().db) }));
}
/** Replace them: { slots: [{ wd, time }] }. */
export async function PUT(req: Request) {
  const b = await body<{ slots?: unknown }>(req);
  return route("editor", (u) => {
    const { db } = runtime();
    const slots = saveSlots(db, b.slots);
    logActivity(db, u.id, "slots_saved", null, { count: slots.length });
    return { slots };
  });
}
