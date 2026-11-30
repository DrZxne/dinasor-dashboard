import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createPost, listPostsBetween, dueTargets, setPostStatus, recordAttempt, getAccount, saveAccount, targetsFor, getPost } from "@/lib/repo";

let db: Db;
beforeEach(() => { db = openDb(":memory:"); });

describe("repo", () => {
  it("creates post with targets", () => {
    const p = createPost(db, { kind: "post", caption: "hi", scheduledAt: "2026-12-01T09:00:00.000Z", platforms: ["instagram", "x"], mediaIds: [] });
    expect(p.targets.map((t) => t.platform).sort()).toEqual(["instagram", "x"]);
    expect(p.targets.every((t) => t.status === "pending" && t.attempts === 0)).toBe(true);
  });

  it("listPostsBetween is inclusive and ordered", () => {
    const mk = (at: string) => createPost(db, { kind: "story", caption: "", scheduledAt: at, platforms: ["instagram"], mediaIds: [] });
    const b = mk("2026-12-02T10:00:00.000Z"); const a = mk("2026-12-01T00:00:00.000Z"); mk("2026-12-05T00:00:00.000Z");
    const r = listPostsBetween(db, "2026-12-01T00:00:00.000Z", "2026-12-02T10:00:00.000Z");
    expect(r.map((p) => p.id)).toEqual([a.id, b.id]);
  });

  it("dueTargets only returns scheduled posts whose time <= now and next_attempt_at <= now", () => {
    const due = createPost(db, { kind: "post", caption: "", scheduledAt: "2026-12-01T09:00:00.000Z", platforms: ["instagram"], mediaIds: [] });
    const draft = createPost(db, { kind: "post", caption: "", scheduledAt: "2026-12-01T09:00:00.000Z", platforms: ["x"], mediaIds: [] });
    const future = createPost(db, { kind: "post", caption: "", scheduledAt: "2026-12-01T11:00:00.000Z", platforms: ["x"], mediaIds: [] });
    setPostStatus(db, due.id, "scheduled"); setPostStatus(db, future.id, "scheduled");
    const now = "2026-12-01T10:00:00.000Z";
    expect(dueTargets(db, now).map((t) => t.postId)).toEqual([due.id]);
    recordAttempt(db, due.id, "instagram", { ok: false, error: "boom", retryable: true }, "2026-12-01T10:05:00.000Z");
    expect(dueTargets(db, now)).toEqual([]);
    expect(dueTargets(db, "2026-12-01T10:05:00.000Z").length).toBe(1);
    expect(draft.status).toBe("draft");
  });

  it("recordAttempt success stores remote id and publishes target", () => {
    const p = createPost(db, { kind: "post", caption: "", scheduledAt: "2026-12-01T09:00:00.000Z", platforms: ["x"], mediaIds: [] });
    recordAttempt(db, p.id, "x", { ok: true, remoteId: "123" }, null);
    const t = getPost(db, p.id)!.targets[0];
    expect(t).toMatchObject({ status: "published", remoteId: "123", attempts: 1 });
  });

  it("accounts round-trip", () => {
    saveAccount(db, { platform: "instagram", handle: "dinasorapp", token: { a: 1 }, status: "connected" });
    expect(getAccount(db, "instagram")).toMatchObject({ handle: "dinasorapp", token: { a: 1 }, status: "connected" });
    expect(getAccount(db, "x")).toBeNull();
  });

  it("targetsFor maps kinds to platforms", () => {
    expect(targetsFor("story")).toEqual(["instagram", "snapchat"]);
    expect(targetsFor("post")).toEqual(["instagram", "x"]);
    expect(targetsFor("reel")).toEqual(["instagram", "tiktok", "snapchat", "x"]);
  });
});
