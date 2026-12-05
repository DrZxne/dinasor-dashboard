import fs from "node:fs";
import type { Db } from "./db";
import type { Ai, FactEntry } from "./ai";
import { getAbout } from "./about";
import { cafesForAi } from "./cafes";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";

export type Fact = { id: number; at: string; line: string; type: string | null; cafe: string | null; city: string | null; startDate: string | null; endDate: string | null; summary: string | null; createdBy: string | null };
type Row = { id: number; at: string; line: string; type: string | null; cafe: string | null; city: string | null; start_date: string | null; end_date: string | null; summary: string | null; created_by: string | null };
const toFact = (r: Row): Fact => ({ id: r.id, at: r.at, line: r.line, type: r.type, cafe: r.cafe, city: r.city, startDate: r.start_date, endDate: r.end_date, summary: r.summary, createdBy: r.created_by });

/** Facts still in force: not archived, and promos not past their end date. Price changes are internal and never listed for the AI. */
export function activeFacts(db: Db, today: string): Fact[] {
  return (db.prepare("SELECT * FROM whats_new WHERE archived=0 AND (end_date IS NULL OR end_date>=?) ORDER BY id DESC").all(today) as Row[]).map(toFact);
}
export function allFacts(db: Db): Fact[] {
  return (db.prepare("SELECT * FROM whats_new ORDER BY id DESC LIMIT 200").all() as Row[]).map(toFact);
}

/** What every AI call may know. Lines about prices are dropped on purpose (the evergreen rule). */
export function factsForAi(db: Db, today: string, file = "content/whats-new.md"): string {
  let base = "";
  try { base = fs.readFileSync(file, "utf8").split("\n").filter((l) => !/price|سعر|ريال|SAR/i.test(l)).join("\n"); } catch { /* optional */ }
  const logged = activeFacts(db, today).filter((f) => f.type !== "price_change")
    .map((f) => `- ${f.summary ?? f.line}${f.cafe ? ` (café: ${f.cafe}${f.city ? `, ${f.city}` : ""})` : ""}${f.startDate || f.endDate ? ` [${f.startDate ?? "…"} → ${f.endDate ?? "…"}]` : ""}`).join("\n");
  const about = getAbout(db).text.split("\n").filter((l) => !/price|سعر|ريال|SAR/i.test(l)).join("\n");
  const cafes = cafesForAi(db);
  return [about && `About Dinasor:\n${about}`, base, cafes, logged && `Logged updates:\n${logged}`].filter(Boolean).join("\n\n");
}

/** Owner logs one line; Claude structures it (or it is kept as-is without a key). */
export async function logFact(db: Db, ai: Ai | null, line: string, by: User, now = new Date()): Promise<Fact> {
  requireRole(by, "editor");
  const text = line.trim();
  if (!text) throw new Error("Write one line about what changed");
  const today = now.toISOString().slice(0, 10);
  let e: FactEntry | null = null;
  try { e = ai ? await ai.parseFact(text, today) : null; } catch { e = null; }
  const r = db.prepare("INSERT INTO whats_new(at,line,type,cafe,city,start_date,end_date,summary,created_by) VALUES(?,?,?,?,?,?,?,?,?)")
    .run(now.toISOString(), text, e?.type ?? "other", e?.cafe ?? null, e?.city ?? null, e?.start_date ?? null, e?.end_date ?? null, e?.summary ?? text, by.id);
  logActivity(db, by.id, "facts.add", null, { line: text.slice(0, 80) }, now);
  return toFact(db.prepare("SELECT * FROM whats_new WHERE id=?").get(Number(r.lastInsertRowid)) as Row);
}

export function archiveFact(db: Db, id: number, by: User): void {
  requireRole(by, "editor");
  db.prepare("UPDATE whats_new SET archived=1 WHERE id=?").run(id);
  logActivity(db, by.id, "facts.archive", null, { id });
}
