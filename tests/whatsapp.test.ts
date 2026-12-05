import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { syncWhatsApp, sendReply, getItem } from "@/lib/inbox";
import { setWaAccount, saveWaSettings, chatMode, handBack, pickWhatsApp, waError, WA_HANDOFF_DEFAULT } from "@/lib/whatsapp";
import type { Ai, ReplyDraft } from "@/lib/ai";
import type { ZernioApi, ZMessage } from "@/lib/zernio-api";

const NOW = new Date("2026-12-01T09:00:00.000Z");
let db: Db, admin: User, sent: { conv: string; text: string }[], msgs: ZMessage[];
const m = (id: string, text: string, at = "2026-12-01T08:59:00.000Z"): ZMessage => ({ id, conversationId: "C1", message: text, direction: "incoming", createdAt: at });

function fakeZ(): ZernioApi {
  return {
    conversations: async () => [{ id: "C1", platform: "whatsapp", accountId: "WA", participantName: "Noura", participantId: "966500000000" }],
    messages: async () => msgs,
    sendMessage: async (conv: string, _acc: string, text: string) => { sent.push({ conv, text }); return {}; },
  } as unknown as ZernioApi;
}
const ai = (byText: (t: string) => Pick<ReplyDraft, "action" | "category">): Ai => ({
  draftReply: async (i: { text: string }) => ({ reply: `رد على ${i.text}`, reason: "r", ...byText(i.text) }),
} as unknown as Ai);
const simple = ai((t) => (t.includes("مشكلة") ? { action: "wait", category: "complaint" } : { action: "auto", category: "how_it_works" }));

beforeEach(() => {
  db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); sent = []; msgs = [];
  setWaAccount(db, { accountId: "WA", phone: "+966 50 000 0000", name: "Dinasor" });
});

describe("whatsapp bot", () => {
  it("bot off: the chat waits for a person, no AI draft spent", async () => {
    msgs = [m("1", "كيف أستخدم الكود؟")];
    const r = await syncWhatsApp(db, fakeZ(), simple, NOW);
    expect(r.added).toBe(1);
    expect(getItem(db, "whatsapp:m:1")).toMatchObject({ status: "new", draft: null });
    expect(sent).toEqual([]);
  });

  it("bot on: answers simple questions at once", async () => {
    saveWaSettings(db, { bot: true }, admin);
    msgs = [m("1", "كيف أستخدم الكود؟")];
    const r = await syncWhatsApp(db, fakeZ(), simple, NOW);
    expect(r.autoSent).toBe(1);
    expect(sent).toEqual([{ conv: "C1", text: "رد على كيف أستخدم الكود؟" }]);
    expect(getItem(db, "whatsapp:m:1")!.status).toBe("auto_sent");
  });

  it("risky: hands the chat to a person, holding message once, bot stays quiet", async () => {
    saveWaSettings(db, { bot: true }, admin);
    msgs = [m("1", "عندي مشكلة بالاشتراك")];
    const r = await syncWhatsApp(db, fakeZ(), simple, NOW);
    expect(r.handoffs).toBe(1);
    expect(sent).toEqual([{ conv: "C1", text: WA_HANDOFF_DEFAULT }]);
    expect(getItem(db, "whatsapp:m:1")!.status).toBe("needs_owner");
    expect(chatMode(db, "C1", NOW).mode).toBe("human");
    msgs = [...msgs, m("2", "كيف أستخدم الكود؟", "2026-12-01T09:01:00.000Z")];
    await syncWhatsApp(db, fakeZ(), simple, new Date("2026-12-01T09:02:00.000Z"));
    expect(sent.length).toBe(1);
    expect(getItem(db, "whatsapp:m:2")!.status).toBe("needs_owner");
    // back to the bot after 24 h, or when handed back
    expect(chatMode(db, "C1", new Date("2026-12-02T10:00:00.000Z")).mode).toBe("bot");
    handBack(db, "C1", admin);
    expect(chatMode(db, "C1", NOW).mode).toBe("bot");
  });

  it("a person replying takes the chat over", async () => {
    saveWaSettings(db, { bot: true }, admin);
    msgs = [m("1", "عندي مشكلة")];
    await syncWhatsApp(db, fakeZ(), simple, NOW);
    await sendReply(db, fakeZ(), "whatsapp:m:1", "أبشري، نشيك عليها الحين", admin, NOW);
    expect(chatMode(db, "C1", NOW)).toMatchObject({ mode: "human", by: admin.id });
  });

  it("several messages in a row get one answer", async () => {
    saveWaSettings(db, { bot: true }, admin);
    msgs = [m("1", "السلام عليكم", "2026-12-01T08:58:00.000Z"), m("2", "كيف أستخدم الكود؟")];
    await syncWhatsApp(db, fakeZ(), simple, NOW);
    expect(sent).toEqual([{ conv: "C1", text: "رد على كيف أستخدم الكود؟" }]);
    expect(getItem(db, "whatsapp:m:1")!.status).toBe("dismissed");
  });

  it("two syncs at once never answer twice", async () => {
    saveWaSettings(db, { bot: true }, admin);
    msgs = [m("1", "كيف أستخدم الكود؟")];
    await Promise.all([syncWhatsApp(db, fakeZ(), simple, NOW), syncWhatsApp(db, fakeZ(), simple, NOW)]);
    expect(sent.length).toBe(1);
  });

  it("settings, account picking and errors", () => {
    expect(() => saveWaSettings(db, { handoff: "الاشتراك بـ 29 ريال" }, admin)).toThrow(/prices/);
    expect(pickWhatsApp([{ _id: "a", platform: "instagram" }, { _id: "w", platform: "whatsapp", username: "+966 50 123 4567", displayName: "Dinasor" }]))
      .toEqual({ accountId: "w", phone: "+966 50 123 4567", name: "Dinasor" });
    expect(pickWhatsApp([{ _id: "w", platform: "whatsapp", isActive: false }])).toBeNull();
    expect(waError("Zernio: (#131047) Re-engagement message")).toMatch(/24 hours/);
  });
});
