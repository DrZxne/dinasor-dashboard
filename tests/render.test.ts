import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb, type Db } from "@/lib/db";
import { saveMedia, readMedia, mediaUrl } from "@/lib/media";
import { renderTemplate, buildTemplateHtml } from "@/lib/render";

const pngSize = (b: Buffer) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) });
let db: Db; let dir: string;
const cfg = { dataDir: "", publicBaseUrl: "https://pc.tail.ts.net:8443" } as never as import("@/lib/config").Config;
beforeAll(() => { db = openDb(":memory:"); dir = fs.mkdtempSync(path.join(os.tmpdir(), "dino-")); (cfg as { dataDir: string }).dataDir = dir; });

describe("media", () => {
  it("saves and reads media by id; unknown id is null", () => {
    const m = saveMedia(db, dir, Buffer.from("hello"), "image/png");
    expect(m.id).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(readMedia(db, m.id)!.bytes.toString()).toBe("hello");
    expect(readMedia(db, m.id)!.mime).toBe("image/png");
    expect(readMedia(db, "nope")).toBeNull();
    expect(mediaUrl(cfg, m.id)).toBe(`https://pc.tail.ts.net:8443/media/${m.id}`);
  });
});

describe("render", () => {
  it("fields are html-escaped and *word* is highlighted", () => {
    const html = buildTemplateHtml("story-fact", { headline: "في <b>كوب</b> *أكثر من ٨٠٠*", body: "x", label: "معلومة قهوة", cta: "رد علينا" });
    expect(html).toContain("&lt;b&gt;كوب&lt;/b&gt;");
    expect(html).toContain('<span class="em">أكثر من ٨٠٠</span>');
  });
  it("story-fact renders 1080x1920 png", async () => {
    const m = await renderTemplate(db, cfg, "story-fact", { label: "معلومة قهوة", headline: "الموكا *اسمها من ميناء*", body: "نص قصير", cta: "كنت تدري؟ رد علينا" });
    const b = readMedia(db, m.id)!.bytes;
    expect(pngSize(b)).toEqual({ w: 1080, h: 1920 });
  });
  it("video-cover uses photo and keeps headline", async () => {
    const photo = saveMedia(db, dir, fs.readFileSync("public/brand/mascot.png"), "image/png");
    const html = buildTemplateHtml("video-cover", { label: "مقهى جديد", headline: "انضم *لديناصور*" }, `file://${path.resolve(dir, photo.path)}`);
    expect(html).toContain("انضم");
    expect(html).toContain(photo.path);
    const m = await renderTemplate(db, cfg, "video-cover", { label: "مقهى جديد", headline: "انضم *لديناصور*" }, photo.id);
    expect(pngSize(readMedia(db, m.id)!.bytes)).toEqual({ w: 1080, h: 1920 });
  });
  it("feed and x sizes", async () => {
    const f = await renderTemplate(db, cfg, "feed-post", { label: "اشتراك ديناصور", headline: "كوب قهوتك *كل يوم علينا*", body: "كود يومي", cta: "حمّل التطبيق" });
    expect(pngSize(readMedia(db, f.id)!.bytes)).toEqual({ w: 1080, h: 1350 });
    const x = await renderTemplate(db, cfg, "x-card", { label: "سؤال", headline: "حار *ولا* بارد؟", body: "" });
    expect(pngSize(readMedia(db, x.id)!.bytes)).toEqual({ w: 1600, h: 900 });
  });
});
