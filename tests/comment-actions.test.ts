import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { createAdmin, type User } from "@/lib/users";
import { getItem } from "@/lib/inbox";
import { chatThread } from "@/lib/engage";
import { commentAction, draftOnRequest, actionError } from "@/lib/comment-actions";
import { saveAccount } from "@/lib/repo";
import { connectZernio, igLikesOk, instagramViaFacebookUrl } from "@/lib/connect";
import type { Ai } from "@/lib/ai";
import type { ZernioApi } from "@/lib/zernio-api";

let db: Db, admin: User, calls: string[];
const NOW = new Date("2026-12-05T09:00:00.000Z");
const z = (fail?: string) => new Proxy({}, { get: (_t, name: string) => async (...a: unknown[]) => {
  calls.push(`${name}:${a.slice(0, 3).join(",")}${a[3] ? `:${a[3]}` : ""}`);
  if (fail) throw new Error(fail);
  return {};
} }) as unknown as ZernioApi;
const add = (id: string, platform: string, author: string, text: string, at: string) =>
  db.prepare("INSERT INTO inbox(id,kind,platform,account_id,post_id,comment_id,author,text,created_at,status) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(id, "comment", platform, "ACC", "P1", `c-${id}`, author, text, at, "new");

beforeEach(() => {
  db = openDb(":memory:"); admin = createAdmin(db, "Owner", "482193"); calls = [];
  add("ig1", "instagram", "sara", "وين الفروع؟", "2026-12-05T08:00:00.000Z");
  add("ig2", "instagram", "sara", "وفي الدمام؟", "2026-12-05T08:05:00.000Z");
  add("tt1", "tiktok", "omar", "😍", "2026-12-05T08:00:00.000Z");
  saveAccount(db, { platform: "instagram", handle: "dinasorapp", status: "connected", token: { accountId: "ACC", via: "zernio", igLogin: "facebook" } });
});

describe("comment actions", () => {
  it("like / hide / pin call Zernio and the thread shows the new state", async () => {
    await commentAction(db, z(), "ig1", "like", admin);
    await commentAction(db, z(), "ig1", "hide", admin);
    await commentAction(db, z(), "tt1", "pin", admin);
    expect(calls).toEqual(["likeComment:P1,ACC,c-ig1", "hideComment:P1,ACC,c-ig1", "pinComment:P1,ACC,c-tt1"]);
    const { msgs } = await chatThread(db, null, "ig2");
    expect(msgs.filter((m) => m.dir === "in").map((m) => [m.item, m.liked, m.hidden])).toEqual([["ig1", true, true], ["ig2", false, false]]);
    await commentAction(db, z(), "ig1", "unlike", admin);
    expect(getItem(db, "ig1")).toBeTruthy();
    expect((db.prepare("SELECT liked FROM inbox WHERE id='ig1'").get() as { liked: number }).liked).toBe(0);
  });

  it("delete removes it on the platform and completes the item", async () => {
    await commentAction(db, z(), "ig2", "delete", admin);
    expect(calls).toEqual(["deleteComment:P1,ACC,c-ig2"]);
    expect(getItem(db, "ig2")!.status).toBe("dismissed");
  });

  it("only what the platform allows; DM reply on Instagram, no prices", async () => {
    await expect(commentAction(db, z(), "tt1", "delete", admin)).rejects.toThrow(/doesn't allow/);
    await expect(commentAction(db, z(), "tt1", "private_reply", admin, "هلا")).rejects.toThrow(/doesn't allow/);
    await expect(commentAction(db, z(), "ig1", "private_reply", admin, "الاشتراك 29 ريال")).rejects.toThrow(/No prices/);
    await commentAction(db, z(), "ig1", "private_reply", admin, "هلا سارة، كل الفروع في التطبيق ☕");
    expect(calls).toEqual(["privateReply:P1,ACC,c-ig1:هلا سارة، كل الفروع في التطبيق ☕"]);
    expect(getItem(db, "ig1")).toMatchObject({ status: "sent", reply: "(DM) هلا سارة، كل الفروع في التطبيق ☕" });
  });

  it("Instagram likes only through the Facebook link; reconnecting moves the inbox to the new connection", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ accounts: [
      { _id: "NEW", platform: "instagram", username: "dinasorapp", isActive: true, permissions: ["instagram_business_basic", "instagram_business_manage_comments"] },
    ] }), { status: 200 })) as typeof fetch;
    await connectZernio(db, "sk_test", admin, fetchFn);
    expect(igLikesOk(db)).toBe(false); // Instagram login: Meta has no like API there
    await expect(commentAction(db, z(), "ig1", "like", admin)).rejects.toThrow(/Facebook login/);
    expect(calls).toEqual([]);
    expect(getItem(db, "ig1")!.accountId).toBe("NEW");
    const viaFacebook = (async () => new Response(JSON.stringify({ accounts: [
      { _id: "FB", platform: "instagram", username: "dinasorapp", isActive: true, permissions: ["instagram_basic", "instagram_manage_comments", "pages_show_list"] },
    ] }), { status: 200 })) as typeof fetch;
    await connectZernio(db, "sk_test", admin, viaFacebook);
    expect(igLikesOk(db)).toBe(true);
    await commentAction(db, z(), "ig1", "like", admin);
    expect(calls).toEqual(["likeComment:P1,FB,c-ig1"]);
  });

  it("Link through Facebook: Zernio's sign-in with the Facebook option; the Facebook-linked Instagram wins when both exist", async () => {
    const asked: string[] = [];
    const fetchFn = (async (u: RequestInfo | URL) => {
      const url = String(u); asked.push(url);
      if (url.includes("/connect/instagram")) return new Response(JSON.stringify({ authUrl: "https://www.facebook.com/dialog/oauth?x=1" }), { status: 200 });
      return new Response(JSON.stringify({ accounts: [
        { _id: "IGL", platform: "instagram", isActive: true, profileId: { _id: "PROF" }, permissions: ["instagram_business_basic"] },
        { _id: "FBL", platform: "instagram", isActive: true, profileId: { _id: "PROF" }, permissions: ["instagram_basic", "instagram_manage_comments"] },
      ] }), { status: 200 });
    }) as typeof fetch;
    expect(await instagramViaFacebookUrl(db, "sk", "https://pc.ts.net:7443/api/connect/instagram-facebook/callback", admin, fetchFn)).toBe("https://www.facebook.com/dialog/oauth?x=1");
    const q = new URL(asked[1]).searchParams;
    expect([q.get("profileId"), q.get("loginMethod"), q.get("scopes")]).toEqual(["PROF", "facebook_login", "posting,analytics,comments,messaging"]);
    await connectZernio(db, "sk", admin, fetchFn);
    expect(igLikesOk(db)).toBe(true);
    expect(getItem(db, "ig1")!.accountId).toBe("FBL");
  });

  it("platform refusals come back in plain words", async () => {
    await expect(commentAction(db, z("Zernio: instagram_likes_require_facebook_login"), "ig1", "like", admin)).rejects.toThrow(/Facebook login/);
    expect(actionError("Zernio: PLATFORM_LIMITATION")).toMatch(/Business connection/);
    expect((db.prepare("SELECT liked FROM inbox WHERE id='ig1'").get() as { liked: number | null }).liked).toBeNull();
  });
});

describe("AI button", () => {
  it("answers the picked message with the earlier ones as context and the person's note", async () => {
    let seen: Parameters<Ai["draftReply"]>[0] | null = null;
    const ai = { draftReply: async (i: Parameters<Ai["draftReply"]>[0]) => { seen = i; return { reply: "هلا سارة 🦖", action: "auto", category: "cafes", reason: "simple" }; } } as unknown as Ai;
    const r = await draftOnRequest(db, null, ai, "ig2", { focus: "وين الفروع؟", note: "تقصد مقاهي الخبر" }, admin, NOW);
    expect(r).toMatchObject({ reply: "هلا سارة 🦖", wait: false, prices: false });
    expect(seen).toMatchObject({ text: "وين الفروع؟", note: "تقصد مقاهي الخبر", history: [] });
    expect(getItem(db, "ig2")!.draft).toBe("هلا سارة 🦖");
    // Default: their latest message, with what came before as history.
    await draftOnRequest(db, null, ai, "ig2", {}, admin, NOW);
    expect(seen).toMatchObject({ text: "وفي الدمام؟", history: ["Customer: وين الفروع؟"] });
  });
});
