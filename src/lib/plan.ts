// Sunday weekly plan: Claude proposes the week, template items become rendered drafts, reels become drafts with a script.
import type { Db } from "./db";
import type { Ai, WeeklyPlan } from "./ai";
import type { Config } from "./config";
import { createPost, getSetting, listPostsBetween, type Platform, type PostKind } from "./repo";
import { factsForAi } from "./facts";
import { renderTemplate } from "./render";
import type { TemplateId } from "../templates";
import { logActivity } from "./activity";
import { targetsFor } from "./kinds";

export type PlanRow = { id: number; weekStart: string; createdAt: string; items: (WeeklyPlan["items"][number] & { postId?: string; error?: string })[]; note: string | null };

/** Next Sunday (Riyadh) as YYYY-MM-DD; if today is Sunday after the plan hour, the one after. */
export function nextWeekStart(now = new Date()): string {
  const riyadh = new Date(now.getTime() + 3 * 3600_000);
  const dow = riyadh.getUTCDay();
  const d = new Date(Date.UTC(riyadh.getUTCFullYear(), riyadh.getUTCMonth(), riyadh.getUTCDate() + ((7 - dow) % 7 || 7)));
  return d.toISOString().slice(0, 10);
}

export async function generatePlan(db: Db, cfg: Pick<Config, "dataDir">, ai: Ai, weekStart: string, byId: string | null, usable: Platform[], now = new Date()): Promise<PlanRow> {
  const lastWeekFrom = new Date(Date.parse(`${weekStart}T00:00:00+03:00`) - 7 * 864e5).toISOString();
  const lastWeek = listPostsBetween(db, lastWeekFrom, `${weekStart}T00:00:00+03:00`).map((p) => `${p.kind} ${p.scheduledAt.slice(0, 10)} ${p.status}: ${p.caption.slice(0, 80)}`).join("\n");
  const plan = await ai.weeklyPlan({ weekStart, facts: factsForAi(db, now.toISOString().slice(0, 10)), whatWorks: getSetting(db, "what_works") ?? "", lastWeek });
  const items: PlanRow["items"] = [];
  for (const it of plan.items) {
    const kind: PostKind = it.kind === "reel" ? "reel" : it.kind;
    const platforms = targetsFor(kind).filter((p) => usable.includes(p));
    const out: PlanRow["items"][number] = { ...it };
    try {
      let mediaIds: string[] = [];
      if (it.template !== "none") {
        const fields = Object.fromEntries(it.fields.map((f) => [f.name, f.value]));
        mediaIds = [(await renderTemplate(db, cfg, it.template as TemplateId, fields)).id];
      }
      const caption = kind === "story" ? "" : [it.caption, it.script ? `\n\n— script —\n${it.script}` : ""].join("").trim();
      out.postId = createPost(db, { kind, caption, scheduledAt: new Date(`${it.day}T${it.time}:00+03:00`).toISOString(), platforms: platforms.length ? platforms : ["instagram"], mediaIds }).id;
    } catch (e) { out.error = (e as Error).message; }
    items.push(out);
  }
  const r = db.prepare("INSERT INTO plans(week_start,created_at,items,note) VALUES(?,?,?,?)").run(weekStart, now.toISOString(), JSON.stringify(items), plan.note);
  logActivity(db, byId, "plan.generate", null, { weekStart, items: items.length }, now);
  return { id: Number(r.lastInsertRowid), weekStart, createdAt: now.toISOString(), items, note: plan.note };
}

export function latestPlan(db: Db): PlanRow | null {
  const r = db.prepare("SELECT * FROM plans ORDER BY id DESC LIMIT 1").get() as { id: number; week_start: string; created_at: string; items: string; note: string | null } | undefined;
  return r ? { id: r.id, weekStart: r.week_start, createdAt: r.created_at, items: JSON.parse(r.items), note: r.note } : null;
}
