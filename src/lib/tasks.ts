// Team tasks (Sprout's Tasks): assign work to a person, optionally linked to an inbox message or a post.
import type { Db } from "./db";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";

export type Task = {
  id: number; title: string; note: string | null; assignee: string | null; assigneeName: string | null; due: string | null;
  status: "open" | "done"; subjectType: "inbox" | "post" | null; subjectId: string | null;
  createdBy: string | null; createdByName: string | null; createdAt: string; doneAt: string | null;
};
const SELECT = `SELECT t.id, t.title, t.note, t.assignee, a.name assigneeName, t.due, t.status, t.subject_type subjectType, t.subject_id subjectId,
  t.created_by createdBy, c.name createdByName, t.created_at createdAt, t.done_at doneAt
  FROM tasks t LEFT JOIN users a ON a.id=t.assignee LEFT JOIN users c ON c.id=t.created_by`;

export type NewTask = { title: string; note?: string; assignee?: string | null; due?: string | null; subjectType?: "inbox" | "post" | null; subjectId?: string | null };

export function createTask(db: Db, input: NewTask, by: User, now = new Date()): Task {
  requireRole(by, "editor");
  const title = input.title?.trim();
  if (!title) throw new Error("Give the task a title");
  if (input.due && !/^\d{4}-\d{2}-\d{2}$/.test(input.due)) throw new Error("Bad due date");
  const r = db.prepare("INSERT INTO tasks(title,note,assignee,due,subject_type,subject_id,created_by,created_at) VALUES(?,?,?,?,?,?,?,?)")
    .run(title.slice(0, 140), input.note?.trim() || null, input.assignee || null, input.due || null, input.subjectType ?? null, input.subjectId ?? null, by.id, now.toISOString());
  const id = Number(r.lastInsertRowid);
  logActivity(db, by.id, "task.create", { type: "task", id: String(id) }, { title, assignee: input.assignee ?? null }, now);
  return getTask(db, id)!;
}

export const getTask = (db: Db, id: number) => (db.prepare(`${SELECT} WHERE t.id=?`).get(id) as Task | undefined) ?? null;

export function listTasks(db: Db, view: "mine" | "open" | "done", me: string): Task[] {
  const where = view === "mine" ? "t.status='open' AND t.assignee=?" : view === "open" ? "t.status='open'" : "t.status='done'";
  const order = view === "done" ? "t.done_at DESC" : "CASE WHEN t.due IS NULL THEN 1 ELSE 0 END, t.due, t.created_at DESC";
  // Spread into plain objects: database rows have no prototype and can't be passed to client components.
  return (db.prepare(`${SELECT} WHERE ${where} ORDER BY ${order} LIMIT 200`).all(...(view === "mine" ? [me] : [])) as Task[]).map((r) => ({ ...r }));
}

export const openTaskCount = (db: Db, me: string) => (db.prepare("SELECT COUNT(*) n FROM tasks WHERE status='open' AND assignee=?").get(me) as { n: number }).n;

export function updateTask(db: Db, id: number, patch: Partial<Pick<NewTask, "title" | "note" | "assignee" | "due">> & { status?: "open" | "done" }, by: User, now = new Date()): Task {
  requireRole(by, "editor");
  const t = getTask(db, id);
  if (!t) throw new Error("not found");
  if (patch.title !== undefined && !patch.title.trim()) throw new Error("Give the task a title");
  db.prepare(`UPDATE tasks SET title=?, note=?, assignee=?, due=? WHERE id=?`).run(
    patch.title?.trim() ?? t.title, patch.note !== undefined ? patch.note.trim() || null : t.note,
    patch.assignee !== undefined ? patch.assignee || null : t.assignee, patch.due !== undefined ? patch.due || null : t.due, id);
  if (patch.status === "done" && t.status !== "done") db.prepare("UPDATE tasks SET status='done', done_at=?, done_by=? WHERE id=?").run(now.toISOString(), by.id, id);
  if (patch.status === "open" && t.status !== "open") db.prepare("UPDATE tasks SET status='open', done_at=NULL, done_by=NULL WHERE id=?").run(id);
  if (patch.status && patch.status !== t.status) logActivity(db, by.id, patch.status === "done" ? "task.done" : "task.reopen", { type: "task", id: String(id) }, { title: t.title }, now);
  return getTask(db, id)!;
}

export function deleteTask(db: Db, id: number, by: User): void {
  requireRole(by, "editor");
  db.prepare("DELETE FROM tasks WHERE id=?").run(id);
  logActivity(db, by.id, "task.delete", { type: "task", id: String(id) });
}

/** Several tasks at once: mark done, reopen or delete. */
export function bulkTasks(db: Db, action: "done" | "open" | "delete", ids: number[], by: User, now = new Date()): number {
  requireRole(by, "editor");
  let n = 0;
  for (const id of ids.slice(0, 200).map(Number).filter(Number.isInteger)) {
    if (!getTask(db, id)) continue;
    if (action === "delete") deleteTask(db, id, by); else updateTask(db, id, { status: action }, by, now);
    n++;
  }
  return n;
}
