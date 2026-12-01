import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { inboxStream, inboxCounts, complete, assign, setTags } from "@/lib/engage";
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
