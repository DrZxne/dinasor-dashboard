import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { listCafes, syncCafes, setSheetLink } from "@/lib/cafes";
import { setSetting } from "@/lib/repo";
import { logActivity } from "@/lib/activity";

/** The partner cafés (synced from the team's Google Sheet). */
export async function GET() {
  return route("viewer", () => ({ cafes: listCafes(runtime().db) }));
}
/** Sync now: { } — or a new sheet link (admins): { sheet: "https://docs.google.com/…" }. */
export async function POST(req: Request) {
  const b = await body<{ sheet?: string }>(req);
  return route(b.sheet ? "admin" : "editor", async (u) => {
    const { db } = runtime();
    if (b.sheet) setSheetLink(db, b.sheet, u);
    try {
      const r = await syncCafes(db);
      logActivity(db, u.id, "cafe.sync", null, { total: r.total, added: r.added.length, left: r.left.length });
      return { ...r, cafes: listCafes(db) };
    } catch (e) { setSetting(db, "cafes_sync_error", (e as Error).message); throw e; }
  });
}
