import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { createPost, getPost, setPostStatus, bulkPosts } from "@/lib/repo";
import { createTask, getTask, bulkTasks } from "@/lib/tasks";
import { getPins, setPins, getMore, DEFAULT_PINS } from "@/lib/navprefs";

let db: Db, admin: User;
beforeEach(() => { db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); });
const at = "2026-12-10T09:00:00.000Z";
const mediaId = () => {
  const id = Math.random().toString(36).slice(2).padEnd(24, "0").slice(0, 24);
  db.prepare("INSERT INTO media(id,path,mime,created_at) VALUES(?,?,?,?)").run(id, `${id}.png`, "image/png", at);
  return id;
};

describe("bulk posts", () => {
  it("approves what it can and reports the rest", () => {
    const ok = createPost(db, { kind: "post", caption: "قهوة", scheduledAt: at, platforms: ["instagram"], mediaIds: [mediaId()] }, admin);
    const noMedia = createPost(db, { kind: "post", caption: "قهوة", scheduledAt: at, platforms: ["instagram"], mediaIds: [] }, admin);
    const r = bulkPosts(db, "approve", [{ id: ok.id, version: ok.version }, { id: noMedia.id, version: noMedia.version }], admin);
    expect(r.done).toBe(1);
    expect(r.failed.map((f) => f.id)).toEqual([noMedia.id]);
    expect(getPost(db, ok.id)?.status).toBe("scheduled");
  });

  it("deletes drafts but keeps published posts", () => {
    const a = createPost(db, { kind: "post", caption: "a", scheduledAt: at, platforms: ["instagram"], mediaIds: [] }, admin);
    const b = createPost(db, { kind: "post", caption: "b", scheduledAt: at, platforms: ["instagram"], mediaIds: [] }, admin);
    setPostStatus(db, b.id, "published");
    const r = bulkPosts(db, "delete", [{ id: a.id, version: a.version }, { id: b.id, version: b.version }], admin);
    expect(r.done).toBe(1);
    expect(getPost(db, a.id)).toBeNull();
    expect(getPost(db, b.id)).not.toBeNull();
  });
});

describe("bulk tasks", () => {
  it("marks done and deletes several at once", () => {
    const ids = ["one", "two", "three"].map((t) => createTask(db, { title: t }, admin).id);
    expect(bulkTasks(db, "done", ids.slice(0, 2), admin)).toBe(2);
    expect(getTask(db, ids[0])?.status).toBe("done");
    expect(getTask(db, ids[2])?.status).toBe("open");
    expect(bulkTasks(db, "delete", [...ids, 999], admin)).toBe(3);
    expect(getTask(db, ids[1])).toBeNull();
  });
});

describe("sidebar pins", () => {
  it("starts with the daily pages; Home can move but never leaves the front", () => {
    expect(getPins(db, admin.id)).toEqual(DEFAULT_PINS);
    expect(setPins(db, admin.id, ["/tasks", "/inbox", "/tasks", "/nope", "/"])).toEqual(["/tasks", "/inbox", "/"]);
    expect(getPins(db, admin.id)).toEqual(["/tasks", "/inbox", "/"]);
    expect(setPins(db, admin.id, ["/inbox"])).toEqual(["/", "/inbox"]);
  });

  it("keeps the order under More; new pages go at the end", () => {
    const pins = setPins(db, admin.id, ["/inbox", "/"], ["/settings", "/tasks", "/inbox", "/nope"]);
    const more = getMore(db, admin.id, pins);
    expect(more.slice(0, 2)).toEqual(["/settings", "/tasks"]);
    expect(more).not.toContain("/inbox");
    expect(more).toContain("/calendar");
  });
});
