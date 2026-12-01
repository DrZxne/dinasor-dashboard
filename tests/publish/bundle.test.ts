import { describe, it, expect } from "vitest";
import { createBundlePublisher, BUNDLE_API } from "@/publish/bundle";
import { connectBundle, refreshSnapchat, snapchatConnectUrl } from "@/lib/bundle";
import { buildPublishers } from "@/lib/scheduler";
import { openDb } from "@/lib/db";
import { createAdmin } from "@/lib/users";
import { getAccount, getSetting } from "@/lib/repo";
import { fakeFetch } from "./helpers";

// Shapes from info.bundle.social/api-reference (upload/from-url, post create/get, social-account connect/by-type, team list), read 2026-12-01.
const opts = { sleep: async () => {}, pollMs: 1, maxWaitMs: 50 };
const video = { caption: "قهوتك اليوم ☕", mediaUrls: ["https://pc.ts.net:10000/media/v"], mimeTypes: ["video/mp4"], idempotencyKey: "post1:snapchat" };

describe("bundle.social Snapchat publisher", () => {
  it("spotlight: uploads from our link, posts now, polls until POSTED", async () => {
    let polls = 0;
    let key = "";
    const f = fakeFetch((url, init) => {
      key = new Headers(init.headers).get("x-api-key") ?? "";
      if (url.endsWith("/api/v1/upload/from-url")) return [200, { id: "U1", type: "video" }];
      if (url.endsWith("/api/v1/post/")) return [200, { id: "P1", status: "SCHEDULED" }];
      if (url.endsWith("/api/v1/post/P1")) return [200, ++polls < 2 ? { id: "P1", status: "PROCESSING", externalData: { SNAPCHAT: { status: "MEDIA_PROCESSING" } } } : { id: "P1", status: "POSTED", externalData: { SNAPCHAT: { status: "PUBLISHED", mediaId: "SNAP9" } } }];
      return [404, {}];
    });
    const r = await createBundlePublisher("bk", "T1", f.fn, opts).publish({ kind: "reel", ...video });
    expect(r).toEqual({ ok: true, remoteId: "SNAP9" });
    expect(key).toBe("bk");
    expect(f.calls[0]).toMatchObject({ url: `${BUNDLE_API}/api/v1/upload/from-url`, method: "POST", body: { teamId: "T1", url: video.mediaUrls[0] } });
    expect(f.calls[1].body).toMatchObject({ teamId: "T1", status: "SCHEDULED", socialAccountTypes: ["SNAPCHAT"], data: { SNAPCHAT: { type: "SPOTLIGHT", uploadIds: ["U1"], description: video.caption } } });
  });

  it("story: image allowed, no caption", async () => {
    const f = fakeFetch((url) => url.includes("upload") ? [200, { id: "U2" }] : [200, { id: "P2", status: "POSTED" }]);
    const r = await createBundlePublisher("bk", "T1", f.fn, opts).publish({ kind: "story", caption: "ignored", mediaUrls: ["https://x/media/i"], mimeTypes: ["image/png"] });
    expect(r).toEqual({ ok: true, remoteId: "P2" });
    expect(f.calls[1].body).toMatchObject({ data: { SNAPCHAT: { type: "STORY", uploadIds: ["U2"] } } });
    expect((f.calls[1].body as { data: { SNAPCHAT: Record<string, unknown> } }).data.SNAPCHAT.description).toBeUndefined();
  });

  it("checks Snapchat's rules before calling", async () => {
    const f = fakeFetch(() => [200, {}]);
    const pub = createBundlePublisher("bk", "T1", f.fn, opts);
    expect(await pub.publish({ kind: "reel", caption: "x", mediaUrls: ["a"], mimeTypes: ["image/png"] })).toMatchObject({ ok: false, retryable: false });
    expect(await pub.publish({ kind: "reel", ...video, caption: "a".repeat(161) })).toMatchObject({ ok: false, error: expect.stringContaining("max 160") });
    expect(await pub.publish({ kind: "story", caption: "", mediaUrls: ["a", "b"], mimeTypes: ["image/png", "image/png"] })).toMatchObject({ ok: false });
    expect(f.calls).toHaveLength(0);
  });

  it("errors: failed post is final; bad key asks to reconnect; network after upload is not resent", async () => {
    const err = fakeFetch((url) => url.includes("upload") ? [200, { id: "U" }] : url.endsWith("/post/") ? [200, { id: "P", status: "ERROR", errors: { SNAPCHAT: "Media too short" } }] : [404, {}]);
    expect(await createBundlePublisher("bk", "T1", err.fn, opts).publish({ kind: "reel", ...video })).toEqual({ ok: false, error: "Snapchat: Media too short", retryable: false, reconnect: undefined });
    const bad = fakeFetch(() => [401, { message: "Unauthorized" }]);
    expect(await createBundlePublisher("bk", "T1", bad.fn, opts).publish({ kind: "reel", ...video })).toMatchObject({ ok: false, reconnect: true, retryable: false });
    let n = 0;
    const flaky = (async (url: RequestInfo | URL) => {
      if (String(url).includes("upload")) return new Response(JSON.stringify({ id: "U" }), { status: 200 });
      n++; throw new Error("socket hang up");
    }) as typeof fetch;
    expect(await createBundlePublisher("bk", "T1", flaky, opts).publish({ kind: "reel", ...video })).toMatchObject({ ok: false, retryable: false, error: expect.stringContaining("Check Snapchat") });
    expect(n).toBe(1);
  });
});

describe("connecting Snapchat through bundle.social", () => {
  it("saves key + team, builds the login link, saves the linked account, and publishes through it", async () => {
    const db = openDb(":memory:"); const admin = createAdmin(db, "Owner", "482193");
    let linked = false;
    const f = fakeFetch((url) => {
      if (url.endsWith("/api/v1/team/?limit=50")) return [200, { items: [], total: 0 }];
      if (url.endsWith("/api/v1/team/")) return [200, { id: "T9", name: "Dinasor" }];
      if (url.endsWith("/api/v1/social-account/connect")) return [200, { url: "https://bundle.social/connect?token=abc" }];
      if (url.includes("/api/v1/social-account/by-type")) return linked ? [200, { id: "SA1", type: "SNAPCHAT", username: "dinasorapp" }] : [404, { message: "Not found" }];
      return [404, {}];
    });
    expect(await connectBundle(db, "bk", admin, f.fn)).toEqual({ teamId: "T9", snapchat: null });
    expect(getSetting(db, "bundle_team_id")).toBe("T9");
    expect(f.calls.find((c) => c.url.endsWith("/api/v1/team/"))?.body).toEqual({ name: "Dinasor" });
    expect(await snapchatConnectUrl(db, "https://pc.ts.net:7443/api/connect/bundle/callback", admin, f.fn)).toBe("https://bundle.social/connect?token=abc");
    expect(f.calls.find((c) => c.url.endsWith("/connect"))?.body).toEqual({ type: "SNAPCHAT", teamId: "T9", redirectUrl: "https://pc.ts.net:7443/api/connect/bundle/callback", snapchatConnectionMethod: "PERSONAL" });
    linked = true;
    expect(await refreshSnapchat(db, f.fn)).toBe("dinasorapp");
    expect(getAccount(db, "snapchat")).toMatchObject({ handle: "dinasorapp", status: "connected", token: { via: "bundle", teamId: "T9", accountId: "SA1" } });
    expect(buildPublishers(db, {}).snapchat?.platform).toBe("snapchat");
  });
});
