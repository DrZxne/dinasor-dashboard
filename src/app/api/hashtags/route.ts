import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { getSets, saveSets, topTags } from "@/lib/hashtags";
import { logActivity } from "@/lib/activity";

/** Saved hashtag sets + the most used tags from published posts. */
export async function GET() {
  return route("viewer", () => { const { db } = runtime(); return { sets: getSets(db), top: topTags(db) }; });
}
/** Replace the saved sets: { sets: [{ name, tags, auto }] }. */
export async function PUT(req: Request) {
  const b = await body<{ sets?: unknown }>(req);
  return route("editor", (u) => {
    const { db } = runtime();
    const sets = saveSets(db, b.sets);
    logActivity(db, u.id, "hashtags_saved", null, { count: sets.length });
    return { sets };
  });
}
