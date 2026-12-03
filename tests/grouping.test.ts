import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { inboxStream, inboxCounts, complete, assign, setTags, chatThread, tiktokWindow, type ChatMsg } from "@/lib/engage";
import { sendReply, getItem, inboxWaiting } from "@/lib/inbox";
import type { ZernioApi } from "@/lib/zernio-api";

let db: Db, admin: User, sent: string[];
const NOW = new Date("2026-12-01T09:00:00.000Z");
const add = (id: string, o: { kind?: string; conv?: string | null; at: string; status?: string; text?: string; reply?: string | null; reason?: string | null }) =>
  db.prepare("INSERT INTO inbox(id,kind,platform,account_id,conversation_id,author,text,created_at,status,reply,reason) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, o.kind ?? "dm", "instagram", "IG", o.conv === undefined ? "C1" : o.conv, "fan", o.text ?? id, o.at, o.status ?? "drafted", o.reply ?? null, o.reason ?? null);
const z = { sendMessage: async (_c: string, _a: string, t: string) => { sent.push(t); return {}; } } as unknown as ZernioApi;

beforeEach(() => {
  db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); sent = [];
  add("old", { at: "2026-11-29T10:00:00.000Z", status: "sent", text: "مرحبا", reply: "أهلين" });
  add("m1", { at: "2026-11-30T10:00:00.000Z", status: "needs_owner", reason: "complaint" });
  add("m2", { at: "2026-11-30T10:01:00.000Z", text: "7 جرام" });
  add("m3", { at: "2026-11-30T10:02:00.000Z", text: "جمل" });
  add("other", { at: "2026-11-30T11:00:00.000Z", conv: "C2" });
  add("c1", { kind: "comment", conv: null, at: "2026-11-30T12:00:00.000Z" });
});

describe("DM chats are grouped", () => {
  it("one card per chat: newest message, most urgent status, earlier messages as a thread", () => {
    const rows = inboxStream(db, {}, admin.id);
    expect(rows.map((r) => r.id)).toEqual(["m3", "c1", "other"]);
    const card = rows[0];
    expect(card).toMatchObject({ id: "m3", status: "needs_owner", reason: "complaint", count: 3 });
    expect(card.thread!.map((t) => t.text)).toEqual(["مرحبا", "m1", "7 جرام"]);
    expect(card.thread![0].reply).toBe("أهلين");
  });

  it("counts chats, not messages", () => {
    expect(inboxWaiting(db)).toBe(3);
    expect(inboxCounts(db, admin.id)).toMatchObject({ open: 3, dm: 2, comment: 1, instagram: 3 });
  });

  it("complete, assign and tags cover the whole chat", () => {
    assign(db, ["m3"], admin.id, admin);
    setTags(db, "m3", ["vip"], admin);
    expect(getItem(db, "m1")).toBeTruthy();
    expect((db.prepare("SELECT COUNT(*) n FROM inbox WHERE conversation_id='C1' AND assignee=? AND tags='[\"vip\"]'").get(admin.id) as { n: number }).n).toBe(3);
    expect(complete(db, ["m3"], admin)).toBe(3);
    expect(getItem(db, "other")!.status).toBe("drafted");
  });

  it("one reply answers the whole chat", async () => {
    await sendReply(db, z, "m3", "أبشر", admin, NOW);
    expect(sent).toEqual(["أبشر"]);
    expect(["m1", "m2", "m3"].map((id) => getItem(db, id)!.status)).toEqual(["sent", "sent", "sent"]);
    expect(getItem(db, "other")!.status).toBe("drafted");
  });
});

describe("the whole chat for the split view", () => {
  it("comes live from Zernio, both sides, oldest first", async () => {
    let asked = 0;
    const live = { messages: async (_c: string, _a: string, limit: number) => { asked = limit; return [
      { id: "z3", conversationId: "C1", message: "شكراً", direction: "incoming", createdAt: "2026-11-30T10:05:00.000Z" },
      { id: "z2", conversationId: "C1", message: "حياك، من التطبيق", direction: "outgoing", createdAt: "2026-11-30T10:03:00.000Z" },
      { id: "z1", conversationId: "C1", direction: "incoming", createdAt: "2026-11-30T10:00:00.000Z", attachments: [{ type: "image", url: "https://cdn.example/p.jpg" }] },
    ]; } } as unknown as ZernioApi;
    const { msgs, live: isLive } = await chatThread(db, live, "m3");
    expect(isLive).toBe(true);
    expect(asked).toBe(50);
    expect(msgs.map((m) => [m.id, m.dir])).toEqual([["z1", "in"], ["z2", "out"], ["z3", "in"]]);
    expect(msgs[0]).toMatchObject({ text: "", picture: "https://cdn.example/p.jpg" });
  });

  it("falls back to saved messages and our replies when Zernio is missing or down", async () => {
    const down = { messages: async () => { throw new Error("Zernio: 500"); } } as unknown as ZernioApi;
    for (const z of [null, down]) {
      const { msgs, live } = await chatThread(db, z, "m3");
      expect(live).toBe(false);
      expect(msgs.map((m) => `${m.dir}:${m.text}`)).toEqual(["in:مرحبا", "out:أهلين", "in:m1", "in:7 جرام", "in:جمل"]);
    }
  });

  it("comments: this person's comments on the same post with our replies", async () => {
    const c = db.prepare("INSERT INTO inbox(id,kind,platform,account_id,post_id,author,text,created_at,status,reply,replied_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
    c.run("k1", "comment", "tiktok", "TT", "P1", "sara", "وين الفروع؟", "2026-11-30T08:00:00.000Z", "sent", "كل المقاهي في التطبيق ☕", "2026-11-30T08:10:00.000Z");
    c.run("k2", "comment", "tiktok", "TT", "P1", "sara", "تمام", "2026-11-30T09:00:00.000Z", "new", null, null);
    c.run("k3", "comment", "tiktok", "TT", "P1", "omar", "😍", "2026-11-30T09:30:00.000Z", "new", null, null);
    const { msgs } = await chatThread(db, null, "k2");
    expect(msgs.map((m) => `${m.dir}:${m.text}`)).toEqual(["in:وين الفروع؟", "out:كل المقاهي في التطبيق ☕", "in:تمام"]);
    expect((await chatThread(db, null, "nope")).msgs).toEqual([]);
  });
});

describe("TikTok reply window", () => {
  const msg = (dir: "in" | "out", at: string): ChatMsg => ({ id: `${dir}${at}`, dir, text: "x", at });
  it("10 replies within 48 h of their last message; a new message opens a new window", () => {
    const outs = Array.from({ length: 3 }, (_, i) => msg("out", `2026-12-01T10:0${i}:00.000Z`));
    expect(tiktokWindow([msg("out", "2026-11-30T09:00:00.000Z"), msg("in", "2026-12-01T09:00:00.000Z"), ...outs]))
      .toEqual({ left: 7, closesAt: "2026-12-03T09:00:00.000Z" });
    expect(tiktokWindow([...outs, msg("in", "2026-12-01T11:00:00.000Z")])).toEqual({ left: 10, closesAt: "2026-12-03T11:00:00.000Z" });
    expect(tiktokWindow([msg("out", "2026-12-01T10:00:00.000Z")])).toBeNull();
  });

  it("only TikTok DMs carry a window", async () => {
    db.prepare("INSERT INTO inbox(id,kind,platform,account_id,conversation_id,author,text,created_at,status) VALUES('tt1','dm','tiktok','TT','TC','hnouv11','صح','2026-12-01T09:00:00.000Z','new')").run();
    expect((await chatThread(db, null, "tt1")).window).toEqual({ left: 10, closesAt: "2026-12-03T09:00:00.000Z" });
    expect((await chatThread(db, null, "m3")).window).toBeNull();
  });
});
