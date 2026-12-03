import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { saveAccount, setSetting } from "@/lib/repo";
import { syncInbox, sendReply, listInbox, autoSendAllowed, dmPicture } from "@/lib/inbox";
import { factsForAi, logFact } from "@/lib/facts";
import type { Ai, ReplyDraft } from "@/lib/ai";
import type { ZernioApi } from "@/lib/zernio-api";

const NOW = new Date("2026-12-01T09:00:00.000Z");
const recent = "2026-11-30T20:00:00.000Z";
let db: Db, admin: User;
beforeEach(() => {
  db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193");
  saveAccount(db, { platform: "instagram", handle: "dinasorapp", status: "connected", token: { accountId: "IG", via: "zernio" } });
  saveAccount(db, { platform: "tiktok", handle: "dinasorapp", status: "connected", token: { accountId: "TT", via: "zernio" } });
});

function fakeZ(sent: unknown[] = []): ZernioApi {
  return {
    commentedPosts: async (acc: string) => [{ id: `P-${acc}`, platform: acc === "IG" ? "instagram" : "tiktok", accountId: acc, content: "منشور", createdTime: recent, commentCount: 2 }],
    comments: async (postId: string) => [
      { id: `${postId}-c1`, message: "وش أقرب مقهى؟", createdTime: recent, from: { username: "sara", name: "Sara", isOwner: false } },
      { id: `${postId}-c2`, message: "شكرًا", createdTime: recent, from: { username: "dinasorapp", isOwner: true } },
      { id: `${postId}-old`, message: "قديم", createdTime: "2026-10-01T00:00:00.000Z", from: { username: "x" } },
    ],
    conversations: async (acc: string) => (acc === "IG" ? [{ id: "CV1", platform: "instagram", accountId: "IG", participantUsername: "lolwa", participantName: "Lolwa" }] : []),
    messages: async () => [
      { id: "M1", conversationId: "CV1", message: "الكود ما اشتغل 😡", direction: "incoming", createdAt: recent },
      { id: "M0", conversationId: "CV1", message: "أهلين", direction: "outgoing", createdAt: recent },
    ],
    replyComment: async (...a: unknown[]) => { sent.push(["comment", ...a]); return {}; },
    sendMessage: async (...a: unknown[]) => { sent.push(["dm", ...a]); return {}; },
    hideComment: async () => ({}), analytics: async () => ({ posts: [] }), followers: async () => [],
  } as unknown as ZernioApi;
}
const fakeAi = (byText: (t: string) => ReplyDraft): Ai => ({
  draftReply: async (i) => byText(i.text), parseFact: async (line) => ({ type: "cafe_added", cafe: "Café X", city: "الخبر", start_date: null, end_date: null, summary: line }),
  weeklyPlan: async () => ({ items: [], note: "" }), weeklyReport: async () => ({ headline: "", went_well: [], didnt: [], top_posts: [], suggestions: [] }),
  tagLibrary: async () => ({ posts: [], what_works: "" }),
});
const praise = (): ReplyDraft => ({ reply: "حياك الله 🌿", action: "auto", category: "cafes", reason: "simple" });
const complaint = (): ReplyDraft => ({ reply: "حقك علينا 🙏", action: "wait", category: "complaint", reason: "complaint" });

describe("inbox", () => {
  it("pulls new comments (not our own, not older than 7 days) and incoming DMs, once", async () => {
    const z = fakeZ();
    const r = await syncInbox(db, z, null, NOW);
    expect(r.added).toBe(3); // IG comment, TikTok comment, IG DM
    expect((await syncInbox(db, z, null, NOW)).added).toBe(0);
    expect(listInbox(db, "needs").map((i) => i.kind).sort()).toEqual(["comment", "comment", "dm"]);
  });

  it("drafts replies; complaints wait for a person; nothing auto-sends in learning mode", async () => {
    const sent: unknown[] = [];
    setSetting(db, "auto_send", "on");
    await syncInbox(db, fakeZ(sent), fakeAi((t) => (t.includes("😡") ? complaint() : praise())), NOW);
    const items = listInbox(db, "all");
    expect(items.find((i) => i.kind === "dm")).toMatchObject({ status: "needs_owner", draft: "حقك علينا 🙏" });
    expect(items.filter((i) => i.kind === "comment").every((i) => i.status === "drafted")).toBe(true);
    expect(sent).toHaveLength(0);
    expect(autoSendAllowed(db, NOW)).toBe(false);
  });

  it("after learning mode, only switched-on simple categories auto-send", async () => {
    const sent: unknown[] = [];
    setSetting(db, "learning_until", "2026-11-01T00:00:00.000Z");
    setSetting(db, "auto_send", "on");
    await syncInbox(db, fakeZ(sent), fakeAi((t) => (t.includes("😡") ? complaint() : praise())), NOW);
    expect(sent.map((s) => (s as unknown[])[0])).toEqual(["comment", "comment"]);
    expect(listInbox(db, "auto")).toHaveLength(2);
    expect(listInbox(db, "needs").map((i) => i.kind)).toEqual(["dm"]);
  });

  it("a person sends an edited reply; it is recorded with who sent it", async () => {
    const sent: unknown[] = [];
    const z = fakeZ(sent);
    await syncInbox(db, z, fakeAi(complaint), NOW);
    const dm = listInbox(db, "needs").find((i) => i.kind === "dm")!;
    const done = await sendReply(db, z, dm.id, "نعتذر منك، أرسل لنا اسم المقهى 🙏", admin, NOW);
    expect(done).toMatchObject({ status: "sent", repliedBy: admin.id, reply: "نعتذر منك، أرسل لنا اسم المقهى 🙏" });
    expect(sent[0]).toEqual(["dm", "CV1", "IG", "نعتذر منك، أرسل لنا اسم المقهى 🙏", `reply:${dm.id}`]);
    await expect(sendReply(db, z, dm.id, "مرة ثانية", admin, NOW)).rejects.toThrow();
  });
});

describe("tiktok messages", () => {
  const tiktokZ = (conversations: (acc: string) => Promise<unknown[]>) => ({
    ...fakeZ(), conversations,
    messages: async (conv: string) => (conv === "TV1" ? [
      { id: "T2", conversationId: "TV1", message: "صح", direction: "incoming", createdAt: recent },
      { id: "T1", conversationId: "TV1", direction: "incoming", createdAt: recent, attachments: [{ type: "image", url: "https://cdn.example/t.jpg" }] },
      { id: "T0", conversationId: "TV1", message: "حياك", direction: "outgoing", createdAt: recent },
    ] : []),
  }) as unknown as ZernioApi;

  it("imports TikTok DMs (text and pictures) next to Instagram ones", async () => {
    const z = tiktokZ(async (acc) => (acc === "TT" ? [{ id: "TV1", platform: "tiktok", accountId: "TT", participantName: "hnouv11" }] : []));
    const r = await syncInbox(db, z, null, NOW);
    expect(r.errors).toEqual([]);
    const dms = listInbox(db, "needs").filter((i) => i.platform === "tiktok" && i.kind === "dm");
    expect(dms.map((d) => [d.id, d.author, d.text, d.postPicture])).toEqual(expect.arrayContaining([
      ["tiktok:m:T2", "hnouv11", "صح", null], ["tiktok:m:T1", "hnouv11", "📷", "https://cdn.example/t.jpg"],
    ]));
    expect(dms).toHaveLength(2);
  });

  it("a TikTok refusal is explained and does not hide TikTok comments", async () => {
    const z = tiktokZ(async (acc) => { if (acc === "TT") throw new Error("Zernio: PLATFORM_LIMITATION"); return []; });
    const r = await syncInbox(db, z, null, NOW);
    expect(r.errors).toEqual(["tiktok messages: TikTok messages need the account reconnected in Zernio (Business connection) and a TikTok Business account"]);
    expect(listInbox(db, "needs").filter((i) => i.platform === "tiktok" && i.kind === "comment")).toHaveLength(1);
  });
});

describe("facts", () => {
  it("logs a line, and never hands prices to the AI", async () => {
    await logFact(db, fakeAi(praise), "أضفنا مقهى X في الخبر", admin, NOW);
    setSetting(db, "info_sheet", "السعر 119 ريال\nنعمل في الرياض والخبر");
    const f = factsForAi(db, "2026-12-01", "content/whats-new.md");
    expect(f).toContain("مقهى X");
    expect(f).toContain("نعمل في الرياض");
    expect(f).not.toMatch(/119|ريال|SAR/);
  });
});

describe("zernio api", () => {
  it("waits and retries when Zernio rate-limits", async () => {
    const { zernioApi } = await import("@/lib/zernio-api");
    let n = 0; const waits: number[] = [];
    const f = (async () => (++n < 3 ? new Response("{}", { status: 429, headers: { "retry-after": "2" } }) : new Response(JSON.stringify({ accounts: [{ _id: "a", platform: "tiktok", currentFollowers: 5 }] }), { status: 200 }))) as typeof fetch;
    const r = await zernioApi("k", f, async (ms) => { waits.push(ms); }).followers(["a"]);
    expect(r[0].currentFollowers).toBe(5);
    expect(waits).toEqual([2000, 2000]);
  });
});

describe("dm pictures", () => {
  it("uses the first picture a customer sent", () => {
    const m = (attachments: unknown[]) => ({ id: "1", conversationId: "C", direction: "incoming" as const, createdAt: recent, attachments: attachments as never });
    expect(dmPicture(m([{ type: "image", url: "https://cdn.example/a.jpg" }]))).toBe("https://cdn.example/a.jpg");
    expect(dmPicture(m([{ type: "share", payload: { url: "https://cdn.example/p.jpg" } }]))).toBe("https://cdn.example/p.jpg");
    expect(dmPicture(m([{ type: "audio", url: "https://cdn.example/a.mp4" }, { type: "file", url: "http://x" }]))).toBeNull();
    expect(dmPicture(m([]))).toBeNull();
  });
});
