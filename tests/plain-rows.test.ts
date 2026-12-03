// Lists handed to client components must be plain objects: database rows have no prototype, and Next refuses them
// ("Only plain objects ... can be passed to Client Components"), which crashes the page.
import { describe, it, expect } from "vitest";
import { openDb } from "@/lib/db";
import { listSaved } from "@/lib/engage";
import { listTasks } from "@/lib/tasks";
import { notesBetween } from "@/lib/publishing";

const plain = (rows: object[]) => rows.length > 0 && rows.every((r) => Object.getPrototypeOf(r) === Object.prototype);

describe("lists for client components", () => {
  it("saved replies, tasks and calendar notes come back as plain objects", () => {
    const db = openDb(":memory:");
    const at = new Date().toISOString();
    db.prepare("INSERT INTO saved_replies(title,body,created_by,created_at) VALUES('Hi','Hello',NULL,?)").run(at);
    db.prepare("INSERT INTO tasks(title,status,created_at) VALUES('Film a reel','open',?)").run(at);
    db.prepare("INSERT INTO cal_notes(day,text,created_at) VALUES('2026-12-05','Black Friday ends',?)").run(at);
    expect(plain(listSaved(db))).toBe(true);
    expect(plain(listTasks(db, "open", "nobody"))).toBe(true);
    expect(plain(notesBetween(db, "2026-12-01", "2026-12-31"))).toBe(true);
  });
});
