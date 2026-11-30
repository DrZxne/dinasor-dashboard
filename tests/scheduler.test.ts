import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb, type Db } from "@/lib/db";
import { createPost, getPost, setPostStatus, saveAccount, getAccount, type Platform, type PublishResult, type PostKind } from "@/lib/repo";
import { saveMedia } from "@/lib/media";
import { runDue, recoverInterrupted } from "@/lib/scheduler";
import type { Publisher, PublishJob } from "@/publish/types";

const cfg = { publicBaseUrl: "https://pc.ts.net:8443" };
const T0 = new Date("2026-12-01T09:00:00.000Z");
const at = (min: number) => new Date(T0.getTime() + min * 60_000);
let db: Db;
beforeEach(() => { db = openDb(":memory:"); });

function fake(platform: Platform, results: PublishResult[] | (() => Promise<PublishResult>)) {
  const jobs: PublishJob[] = [];
  const p: Publisher = { platform, async publish(job) { jobs.push(job); return typeof results === "function" ? results() : results.shift() ?? { ok: true, remoteId: `${platform}-id` }; } };
  return { p, jobs };
}
function scheduled(platforms: Platform[], scheduledAt = T0, kind: PostKind = "post", mediaIds: string[] = []) {
  const post = createPost(db, { kind, caption: "قهوة", scheduledAt: scheduledAt.toISOString(), platforms, mediaIds });
  setPostStatus(db, post.id, "scheduled");
  return post;
}

describe("scheduler", () => {
  it("publishes due post to all targets", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dino-"));
    const m = saveMedia(db, dir, Buffer.from("png"), "image/png");
    const post = scheduled(["instagram", "x"], T0, "post", [m.id]);
    const ig = fake("instagram", []), x = fake("x", []);
    const report = await runDue(db, cfg, { instagram: ig.p, x: x.p }, at(1));
    expect(report.published).toBe(2);
    expect(ig.jobs[0]).toEqual({ kind: "post", caption: "قهوة", mediaUrls: [`${cfg.publicBaseUrl}/media/${m.id}`], mimeTypes: ["image/png"], idempotencyKey: `${post.id}:instagram` });
    const after = getPost(db, post.id)!;
    expect(after.status).toBe("published");
    expect(after.targets.map((t) => [t.platform, t.status, t.remoteId])).toEqual([["instagram", "published", "instagram-id"], ["x", "published", "x-id"]]);
  });

  it("does not publish before the scheduled time", async () => {
    scheduled(["x"], at(10));
    const x = fake("x", []);
    await runDue(db, cfg, { x: x.p }, at(5));
    expect(x.jobs).toHaveLength(0);
  });

  it("boot after long downtime", async () => {
    const late = scheduled(["instagram"], at(-30));
    const tooLate = scheduled(["instagram"], at(-180));
    const ig = fake("instagram", []);
    const r = await runDue(db, cfg, { instagram: ig.p }, T0);
    await runDue(db, cfg, { instagram: ig.p }, at(1));
    expect(r).toMatchObject({ published: 1, missed: 1 });
    expect(ig.jobs).toHaveLength(1);
    expect(getPost(db, late.id)!.status).toBe("published");
    expect(getPost(db, tooLate.id)!.status).toBe("missed");
  });

  it("retries 3 times then fails", async () => {
    const post = scheduled(["x"]);
    const x = fake("x", async () => ({ ok: false, error: "X: busy", retryable: true }));
    await runDue(db, cfg, { x: x.p }, T0);
    await runDue(db, cfg, { x: x.p }, at(1)); // too soon: waits 5 min
    expect(x.jobs).toHaveLength(1);
    expect(getPost(db, post.id)!.status).toBe("publishing");
    await runDue(db, cfg, { x: x.p }, at(5));
    await runDue(db, cfg, { x: x.p }, at(10));
    await runDue(db, cfg, { x: x.p }, at(15));
    expect(x.jobs).toHaveLength(3);
    const p = getPost(db, post.id)!;
    expect(p.status).toBe("failed");
    expect(p.targets[0]).toMatchObject({ status: "failed", attempts: 3, error: "X: busy" });
  });

  it("partial when one platform fails", async () => {
    const post = scheduled(["instagram", "x"]);
    const ig = fake("instagram", []), x = fake("x", [{ ok: false, error: "too long", retryable: false }]);
    await runDue(db, cfg, { instagram: ig.p, x: x.p }, T0);
    expect(getPost(db, post.id)!.status).toBe("partial");
  });

  it("reconnect stops retries and flags the account", async () => {
    saveAccount(db, { platform: "x", handle: "dinasorapp", token: {}, status: "connected" });
    const post = scheduled(["x"]);
    const x = fake("x", async () => ({ ok: false, error: "X: reconnect", reconnect: true, retryable: false }));
    await runDue(db, cfg, { x: x.p }, T0);
    await runDue(db, cfg, { x: x.p }, at(10));
    expect(x.jobs).toHaveLength(1);
    expect(getPost(db, post.id)!.targets[0].status).toBe("failed");
    expect(getAccount(db, "x")!.status).toBe("reconnect_needed");
  });

  it("snapchat without a connection becomes a manual task", async () => {
    const post = scheduled(["instagram", "snapchat"], T0, "story");
    const ig = fake("instagram", []);
    const r = await runDue(db, cfg, { instagram: ig.p }, T0);
    expect(r).toMatchObject({ published: 1, manual: 1 });
    const p = getPost(db, post.id)!;
    expect(p.status).toBe("published");
    expect(p.targets.find((t) => t.platform === "snapchat")).toMatchObject({ status: "manual" });
    await runDue(db, cfg, { instagram: ig.p }, at(10));
    expect(ig.jobs).toHaveLength(1);
  });

  it("snapchat uses zernio when connected", async () => {
    const post = scheduled(["snapchat"], T0, "story");
    const sc = fake("snapchat", []);
    await runDue(db, cfg, { snapchat: sc.p }, T0);
    expect(sc.jobs).toHaveLength(1);
    expect(getPost(db, post.id)!.targets[0].status).toBe("published");
  });

  it("platform without a connected account fails with a clear message", async () => {
    const post = scheduled(["tiktok"], T0, "reel");
    await runDue(db, cfg, {}, T0);
    const t = getPost(db, post.id)!.targets[0];
    expect(t.status).toBe("failed");
    expect(t.error).toMatch(/tiktok/i);
  });

  it("overlapping runs never publish twice", async () => {
    scheduled(["instagram"]);
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const ig = fake("instagram", async () => { await gate; return { ok: true, remoteId: "1" }; });
    const a = runDue(db, cfg, { instagram: ig.p }, T0);
    const b = runDue(db, cfg, { instagram: ig.p }, T0);
    release(); await Promise.all([a, b]);
    expect(ig.jobs).toHaveLength(1);
  });

  it("targets interrupted by a crash are failed, not re-posted", async () => {
    const post = scheduled(["instagram"]);
    db.prepare("UPDATE post_targets SET status='publishing' WHERE post_id=?").run(post.id);
    setPostStatus(db, post.id, "publishing");
    expect(recoverInterrupted(db)).toBe(1);
    const ig = fake("instagram", []);
    await runDue(db, cfg, { instagram: ig.p }, at(1));
    expect(ig.jobs).toHaveLength(0);
    const p = getPost(db, post.id)!;
    expect(p.targets[0].status).toBe("failed");
    expect(p.targets[0].error).toMatch(/check/i);
    expect(p.status).toBe("failed");
  });
});

describe("buildPublishers", () => {
  it("only builds publishers for connected accounts with what they need", async () => {
    const { buildPublishers } = await import("@/lib/scheduler");
    const { setSetting } = await import("@/lib/repo");
    saveAccount(db, { platform: "x", handle: "d", token: { accessToken: "a" }, status: "connected" });
    saveAccount(db, { platform: "instagram", handle: "d", token: {}, status: "reconnect_needed" });
    saveAccount(db, { platform: "tiktok", handle: "d", token: { accountId: "acc1" }, status: "connected" });
    expect(Object.keys(buildPublishers(db, {})).sort()).toEqual(["x"]);
    setSetting(db, "zernio_api_key", "sk_1");
    expect(Object.keys(buildPublishers(db, {})).sort()).toEqual(["tiktok", "x"]);
    saveAccount(db, { platform: "instagram", handle: "d", token: { accountId: "acc_ig", via: "zernio" }, status: "connected" });
    const pubs = buildPublishers(db, {});
    expect(pubs.instagram?.platform).toBe("instagram"); // Instagram through Zernio when connected that way
  });
});
