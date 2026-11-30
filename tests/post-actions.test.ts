import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { createPost, getPost, setPostStatus, republish, markManualDone, deletePost, needsYou, saveAccount } from "@/lib/repo";
import { runDue } from "@/lib/scheduler";

let db: Db, admin: User;
const T0 = new Date("2026-12-01T09:00:00.000Z");
beforeEach(() => { db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); });
const mk = (status: Parameters<typeof setPostStatus>[2], platforms: ("instagram" | "snapchat" | "x")[] = ["instagram"], kind: "post" | "story" = "post") => {
  const p = createPost(db, { kind, caption: "قهوة", scheduledAt: T0.toISOString(), platforms, mediaIds: [] }, admin);
  setPostStatus(db, p.id, status); return p;
};

describe("post actions", () => {
  it("publish now resets failed targets and the time, then the scheduler sends it", async () => {
    const p = mk("missed");
    const later = new Date(T0.getTime() + 5 * 3600_000);
    republish(db, p.id, admin, later);
    expect(getPost(db, p.id)).toMatchObject({ status: "scheduled", scheduledAt: later.toISOString() });
    const jobs: unknown[] = [];
    await runDue(db, { publicBaseUrl: "https://x" }, { instagram: { platform: "instagram", publish: async (j) => { jobs.push(j); return { ok: true, remoteId: "1" }; } } }, later);
    expect(jobs).toHaveLength(1);
  });

  it("manual done marks the snapchat target published", () => {
    const p = mk("published", ["snapchat"], "story");
    db.prepare("UPDATE post_targets SET status='manual' WHERE post_id=?").run(p.id);
    expect(markManualDone(db, p.id, "snapchat", admin).targets[0].status).toBe("published");
    expect(() => markManualDone(db, p.id, "snapchat", admin)).toThrow();
  });

  it("published posts can't be deleted; drafts can", () => {
    const pub = mk("published"), draft = mk("draft");
    expect(() => deletePost(db, pub.id, admin)).toThrow();
    deletePost(db, draft.id, admin);
    expect(getPost(db, draft.id)).toBeNull();
  });

  it("needs-you lists reconnects first, then failures, missed, manual and approvals", () => {
    saveAccount(db, { platform: "x", handle: "d", token: {}, status: "reconnect_needed" });
    const draft = mk("draft"), missed = mk("missed");
    const story = mk("published", ["snapchat"], "story");
    db.prepare("UPDATE post_targets SET status='manual' WHERE post_id=?").run(story.id);
    expect(needsYou(db).map((n) => n.kind)).toEqual(["reconnect", "missed", "manual", "approve"]);
    expect(needsYou(db).find((n) => n.kind === "approve")).toMatchObject({ post: { id: draft.id } });
    expect(needsYou(db).find((n) => n.kind === "missed")).toMatchObject({ post: { id: missed.id } });
  });
});
