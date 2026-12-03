import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { createPost, setPostStatus } from "@/lib/repo";
import { saveMedia } from "@/lib/media";
import { deleteAsset, listAssets } from "@/lib/publishing";

let db: Db, admin: User, dir: string;
beforeEach(() => {
  db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193");
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "dino-assets-"));
});
const post = (mediaIds: string[], status: "scheduled" | "published") => {
  const p = createPost(db, { kind: "post", caption: "قهوة", scheduledAt: "2026-12-05T17:00:00.000Z", platforms: ["instagram"], mediaIds });
  setPostStatus(db, p.id, status);
};

describe("deleting library files", () => {
  it("removes an unused file from the library and the disk", () => {
    const m = saveMedia(db, dir, Buffer.from("png"), "image/png");
    expect(deleteAsset(db, dir, m.id, admin)).toEqual({ deleted: true, waiting: 0 });
    expect(listAssets(db)).toEqual([]);
    expect(fs.existsSync(path.join(dir, m.path))).toBe(false);
  });

  it("refuses while a post that hasn't gone out uses it", () => {
    const m = saveMedia(db, dir, Buffer.from("png"), "image/png");
    post([m.id], "scheduled");
    expect(deleteAsset(db, dir, m.id, admin)).toEqual({ deleted: false, waiting: 1 });
    expect(listAssets(db)).toHaveLength(1);
    expect(fs.existsSync(path.join(dir, m.path))).toBe(true);
  });

  it("allows it when only published posts use it", () => {
    const m = saveMedia(db, dir, Buffer.from("png"), "image/png");
    post([m.id], "published");
    deleteAsset(db, dir, m.id, admin);
    expect(listAssets(db)).toEqual([]);
    expect((db.prepare("SELECT COUNT(*) n FROM post_media WHERE media_id=?").get(m.id) as { n: number }).n).toBe(0);
  });
});
