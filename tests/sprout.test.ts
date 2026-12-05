import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, createUser, acceptInvite, type User } from "@/lib/users";
import { inboxStream, inboxCounts, assign, setTags, complete, reopen, replying, contactHistory, addSaved, allTags } from "@/lib/engage";
import { createTask, listTasks, updateTask, openTaskCount } from "@/lib/tasks";
import { addNote, notesBetween, createCampaign, setCampaign, campaignStats, utm, listAssets, updateAsset } from "@/lib/publishing";
import { publishTrend, followerTrend, postTable, bestTimes, inboxReport, tagReport, toCsv } from "@/lib/reports";
import { createPost } from "@/lib/repo";

const NOW = new Date("2026-12-01T09:00:00.000Z");
let db: Db, admin: User, sara: User;
const msg = (id: string, o: Partial<Record<string, string | null>> = {}) =>
  db.prepare(`INSERT INTO inbox(id,kind,platform,account_id,author,author_name,text,created_at,status,replied_at,replied_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
    .run(id, o.kind ?? "comment", o.platform ?? "instagram", "IG", o.author ?? "fan", "Fan", o.text ?? "hello", o.created ?? "2026-11-30T10:00:00.000Z", o.status ?? "new", o.replied ?? null, o.by ?? null);
const lib = (id: string, platform: string, at: string, views: number, likes: number, tags?: object) =>
  db.prepare("INSERT INTO library(remote_id,platform,published_at,caption,views,likes,comments,shares,saves,tags) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(id, platform, at, `cap ${id}`, views, likes, 1, 1, 0, tags ? JSON.stringify(tags) : null);

beforeEach(() => {
  db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193");
  const { user, inviteCode } = createUser(db, { name: "Sara", role: "editor" }, admin);
  sara = acceptInvite(db, inviteCode, "135791", NOW) ?? user;
});

describe("smart inbox", () => {
  it("filters, assigns, tags, completes and reopens", () => {
    msg("a"); msg("b", { platform: "tiktok" }); msg("c", { kind: "dm", text: "where is the cafe" }); msg("d", { status: "sent" });
    expect(inboxStream(db, {}, admin.id).map((r) => r.id).sort()).toEqual(["a", "b", "c"]);
    expect(inboxStream(db, { net: "tiktok" }, admin.id).map((r) => r.id)).toEqual(["b"]);
    expect(inboxStream(db, { type: "dm" }, admin.id).map((r) => r.id)).toEqual(["c"]);
    expect(inboxStream(db, { text: "cafe" }, admin.id).map((r) => r.id)).toEqual(["c"]);
    assign(db, ["a", "b"], sara.id, admin);
    expect(inboxStream(db, { who: "me" }, sara.id).length).toBe(2);
    expect(inboxCounts(db, sara.id).me).toBe(2);
    expect(setTags(db, "a", ["#praise", "praise", " question "], admin)).toEqual(["praise", "question"]);
    expect(inboxStream(db, { tag: "question" }, admin.id).map((r) => r.id)).toEqual(["a"]);
    expect(allTags(db)).toEqual(["praise", "question"]);
    expect(complete(db, ["a", "b", "d"], admin)).toBe(2);
    expect(inboxStream(db, { st: "done" }, admin.id).map((r) => r.id).sort()).toEqual(["a", "b", "d"]);
    reopen(db, "a", admin);
    expect(inboxStream(db, {}, admin.id).map((r) => r.id).sort()).toEqual(["a", "c"]);
  });
  it("warns when a teammate is already replying", () => {
    msg("a");
    expect(replying(db, "a", admin, NOW)).toBeNull();
    expect(replying(db, "a", sara, NOW)?.name).toBe("Owner");
    expect(replying(db, "a", sara, new Date(NOW.getTime() + 120_000))).toBeNull();
  });
  it("shows earlier messages from the same person", () => {
    msg("a", { author: "lolwa" }); msg("b", { author: "lolwa", created: "2026-11-20T10:00:00.000Z" }); msg("c", { author: "other" });
    expect(contactHistory(db, "a").map((r) => r.id)).toEqual(["b"]);
  });
  it("refuses saved replies that mention prices", () => {
    expect(() => addSaved(db, "Price", "السعر 29 ريال", admin)).toThrow();
    expect(addSaved(db, "Cafés", "كل المقاهي في التطبيق ☕", admin).id).toBeGreaterThan(0);
  });
});

describe("tasks", () => {
  it("assigns, lists and completes", () => {
    const t = createTask(db, { title: "Reply to the café", assignee: sara.id, due: "2026-12-02", subjectType: "inbox", subjectId: "a" }, admin, NOW);
    expect(t.assigneeName).toBe("Sara");
    expect(openTaskCount(db, sara.id)).toBe(1);
    expect(listTasks(db, "mine", sara.id)).toHaveLength(1);
    updateTask(db, t.id, { status: "done" }, sara, NOW);
    expect(listTasks(db, "done", sara.id)[0].doneAt).toBe(NOW.toISOString());
    expect(openTaskCount(db, sara.id)).toBe(0);
    expect(() => createTask(db, { title: " " }, admin)).toThrow();
  });
});

describe("publishing", () => {
  it("keeps calendar notes and campaign results", () => {
    addNote(db, "2026-12-05", "Black Friday ends", admin, NOW);
    expect(notesBetween(db, "2026-12-01", "2026-12-07")[0]).toMatchObject({ text: "Black Friday ends", by: "Owner" });
    const c = createCampaign(db, { name: "Black Friday" }, admin, NOW);
    const p = createPost(db, { kind: "post", caption: "x", scheduledAt: NOW.toISOString(), platforms: ["instagram"], mediaIds: [] }, admin);
    setCampaign(db, { postId: p.id }, c.id, admin);
    db.prepare("UPDATE post_targets SET remote_id='R1' WHERE post_id=?").run(p.id);
    lib("R1", "instagram", "2026-11-28T18:00:00.000Z", 1000, 50);
    lib("R2", "tiktok", "2026-11-28T18:00:00.000Z", 500, 10);
    setCampaign(db, { remoteId: "R2" }, c.id, admin);
    const s = campaignStats(db, c.id);
    expect(s.posts.map((x) => x.id).sort()).toEqual(["R1", "R2"]);
    expect(s.views).toBe(1500);
    expect(postTable(db, 30, "views", undefined, NOW)[0].campaign).toBe("Black Friday");
  });
  it("builds UTM links", () => {
    expect(utm("https://dinasor.app/download?x=1", { source: "instagram", campaign: "Black Friday" }))
      .toBe("https://dinasor.app/download?x=1&utm_source=instagram&utm_medium=social&utm_campaign=black_friday");
  });
  it("names and tags assets", () => {
    db.prepare("INSERT INTO media(id,path,mime,created_at) VALUES('m1','p','image/png',?)").run(NOW.toISOString());
    updateAsset(db, "m1", { name: "Latte", tags: ["#latte", "cafe"] }, admin);
    expect(listAssets(db, { tag: "latte" })[0]).toMatchObject({ name: "Latte", tags: ["latte", "cafe"] });
    expect(listAssets(db, { type: "video" })).toHaveLength(0);
  });
});

describe("reports", () => {
  beforeEach(() => {
    lib("A", "instagram", "2026-11-29T18:30:00.000Z", 1000, 100, { format: "reel", topic: "cafes" }); // Sun 21:30 Riyadh
    lib("B", "instagram", "2026-11-22T19:00:00.000Z", 800, 80, { format: "reel", topic: "cafes" });  // Sun 22:00 Riyadh
    lib("C", "tiktok", "2026-11-30T06:00:00.000Z", 3000, 30, { format: "story", topic: "facts" });   // Mon 09:00 Riyadh
    db.prepare("INSERT INTO metrics_daily(day,platform,followers,views,likes,comments,shares) VALUES('2026-11-25','instagram',800,0,0,0,0),('2026-11-30','instagram',897,0,0,0,0)").run();
  });
  it("trends by publish day and carries followers forward", () => {
    const t = publishTrend(db, 7, "views", NOW);
    expect(t.days).toHaveLength(7);
    const ig = t.series.find((s) => s.key === "instagram")!;
    expect(ig.values[t.days.indexOf("2026-11-29")]).toBe(1000);
    const f = followerTrend(db, 7, NOW).series.find((s) => s.key === "instagram")!;
    expect(f.values.at(-1)).toBe(897);
    expect(f.values[0]).toBe(800);
  });
  it("finds the best time from engagement rate", () => {
    const h = bestTimes(db, undefined, NOW);
    expect(h.posts).toBe(3);
    expect(h.best[0]).toMatchObject({ dow: 0, hour: 22, posts: 2 });
  });
  it("sorts posts and groups tags", () => {
    expect(postTable(db, 30, "views", undefined, NOW)[0].id).toBe("C");
    expect(postTable(db, 30, "rate", undefined, NOW)[0].id).toBe("B");
    const g = tagReport(db, 30, NOW);
    expect(g.topic[0].name).toBe("facts");
    expect(g.format.find((x) => x.name === "reel")?.posts).toBe(2);
  });
  it("measures response times per person", () => {
    msg("a", { status: "sent", created: "2026-11-30T10:00:00.000Z", replied: "2026-11-30T10:30:00.000Z", by: sara.id });
    msg("b", { status: "sent", created: "2026-11-30T10:00:00.000Z", replied: "2026-11-30T11:30:00.000Z", by: sara.id });
    msg("c", { status: "dismissed", by: admin.id }); msg("d");
    const r = inboxReport(db, 7, NOW);
    expect(r).toMatchObject({ received: 4, replied: 2, completed: 1, open: 1, medianMinutes: 60 });
    expect(r.people[0]).toMatchObject({ name: "Sara", replies: 2, medianMinutes: 60 });
  });
  it("writes safe CSV", () => {
    expect(toCsv([{ a: "=SUM(1)", b: 'x,"y"' }])).toBe('﻿a,b\r\n\'=SUM(1),"x,""y"""');
  });
});
