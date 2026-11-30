import type { Db } from "./db";

export type Activity = {
  id: number; at: string; userId: string | null; userName: string | null; action: string;
  subjectType: string | null; subjectId: string | null; details: Record<string, unknown> | null;
};

/** Actions are dotted verbs: post.create, post.update, post.approve, team.add, team.role, team.disable, settings.zernio … */
export function logActivity(db: Db, userId: string | null, action: string, subject?: { type: string; id: string } | null, details?: Record<string, unknown>, at = new Date()): void {
  db.prepare("INSERT INTO activity(at,user_id,action,subject_type,subject_id,details_json) VALUES(?,?,?,?,?,?)")
    .run(at.toISOString(), userId, action, subject?.type ?? null, subject?.id ?? null, details ? JSON.stringify(details) : null);
}

/** Newest first. `beforeId` pages backwards. */
export function listActivity(db: Db, opts: { limit?: number; beforeId?: number; userId?: string; subjectId?: string } = {}): Activity[] {
  const where: string[] = [], args: (string | number)[] = [];
  if (opts.beforeId) { where.push("a.id<?"); args.push(opts.beforeId); }
  if (opts.userId) { where.push("a.user_id=?"); args.push(opts.userId); }
  if (opts.subjectId) { where.push("a.subject_id=?"); args.push(opts.subjectId); }
  const rows = db.prepare(`SELECT a.id, a.at, a.user_id, u.name, a.action, a.subject_type, a.subject_id, a.details_json FROM activity a
    LEFT JOIN users u ON u.id=a.user_id ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY a.id DESC LIMIT ?`)
    .all(...args, Math.min(opts.limit ?? 50, 500)) as { id: number; at: string; user_id: string | null; name: string | null; action: string; subject_type: string | null; subject_id: string | null; details_json: string | null }[];
  return rows.map((r) => ({
    id: r.id, at: r.at, userId: r.user_id, userName: r.name, action: r.action,
    subjectType: r.subject_type, subjectId: r.subject_id, details: r.details_json ? JSON.parse(r.details_json) : null,
  }));
}
