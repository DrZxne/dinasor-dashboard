import { describe, it, expect } from "vitest";
import { createZernioPublisher, ZERNIO_API } from "@/publish/zernio";
import { fakeFetch } from "./helpers";

// Request/response shapes confirmed against docs.zernio.com on 2026-11-30 (posts/create-post, platforms/tiktok/fields, platforms/snapchat/posts, guides/error-handling).
const opts = { sleep: async () => {}, pollMs: 1, maxWaitMs: 50 };
const video = { caption: "قهوتك اليوم ☕", mediaUrls: ["https://pc.ts.net:8443/media/v"], mimeTypes: ["video/mp4"], idempotencyKey: "post1:tiktok" };
const created = (platform: string, status: string, extra: Record<string, unknown> = {}) =>
  ({ message: "ok", post: { _id: "ZP1", status, platforms: [{ platform, status, ...extra }] } });
type Body = { platforms: { platform: string; accountId: string; platformSpecificData?: Record<string, unknown> }[]; content?: string; publishNow?: boolean; mediaItems: unknown[]; tiktokSettings?: unknown };

describe("zernio publisher", () => {
  it("tiktok video direct-posts (draft false) with required consent fields", async () => {
    const f = fakeFetch(() => [201, created("tiktok", "published", { platformPostId: "TT9" })]);
    const r = await createZernioPublisher("tiktok", "sk_k", "acc_tt", f.fn, opts).publish({ kind: "reel", ...video });
    expect(r).toEqual({ ok: true, remoteId: "TT9" });
    const c = f.calls[0];
    expect(c.url).toBe(`${ZERNIO_API}/posts`);
    const b = c.body as Body;
    expect(b).toMatchObject({ content: video.caption, publishNow: true, mediaItems: [{ url: video.mediaUrls[0], type: "video" }] });
    expect(b.platforms).toEqual([{ platform: "tiktok", accountId: "acc_tt", platformSpecificData: { tiktokSettings: {
      privacy_level: "PUBLIC_TO_EVERYONE", allow_comment: true, allow_duet: true, allow_stitch: true,
      content_preview_confirmed: true, express_consent_given: true, draft: false,
    } } }]);
  });

  it("sends auth and idempotency headers", async () => {
    let headers = new Headers();
    const f = fakeFetch((_u, init) => { headers = new Headers(init.headers); return [201, created("tiktok", "published")]; });
    await createZernioPublisher("tiktok", "sk_k", "acc_tt", f.fn, opts).publish({ kind: "reel", ...video });
    expect(headers.get("authorization")).toBe("Bearer sk_k");
    expect(headers.get("idempotency-key")).toBe("post1:tiktok");
  });

  it("snapchat story posts as story without caption", async () => {
    const f = fakeFetch(() => [201, created("snapchat", "published")]);
    const r = await createZernioPublisher("snapchat", "sk_k", "acc_sc", f.fn, opts)
      .publish({ kind: "story", caption: "ignored", mediaUrls: ["https://pc/media/s"], mimeTypes: ["image/png"] });
    expect(r).toEqual({ ok: true, remoteId: "ZP1" });
    const b = f.calls[0].body as Body;
    expect(b.platforms[0].platformSpecificData).toEqual({ contentType: "story" });
    expect(b.content).toBeUndefined();
    expect(b.mediaItems).toEqual([{ url: "https://pc/media/s", type: "image" }]);
  });

  it("snapchat spotlight for kind video", async () => {
    const f = fakeFetch(() => [201, created("snapchat", "published")]);
    await createZernioPublisher("snapchat", "sk_k", "acc_sc", f.fn, opts).publish({ ...video, kind: "video" });
    const b = f.calls[0].body as Body;
    expect(b.platforms[0].platformSpecificData).toEqual({ contentType: "spotlight" });
    expect(b.content).toBe(video.caption);
  });

  it("spotlight caption over 160 chars fails before any API call", async () => {
    const f = fakeFetch(() => [201, {}]);
    const r = await createZernioPublisher("snapchat", "sk_k", "acc_sc", f.fn, opts).publish({ ...video, kind: "video", caption: "ق".repeat(161) });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect(f.calls).toHaveLength(0);
  });

  it("api error message surfaced", async () => {
    const f = fakeFetch(() => [400, { error: "Video must be 9:16", type: "invalid_request_error", code: "invalid_field_value" }]);
    const r = await createZernioPublisher("snapchat", "sk_k", "acc_sc", f.fn, opts).publish({ ...video, kind: "video" });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect((r as { error: string }).error).toContain("Video must be 9:16");
  });

  it("partial failure (207) reports the platform error", async () => {
    const f = fakeFetch(() => [207, { post: { _id: "ZP1", status: "failed", platforms: [{ platform: "tiktok", status: "failed" }] }, platformResults: [{ platform: "tiktok", status: "failed", error: "Daily post limit reached" }] }]);
    const r = await createZernioPublisher("tiktok", "sk_k", "acc_tt", f.fn, opts).publish({ kind: "reel", ...video });
    expect(r).toMatchObject({ ok: false });
    expect((r as { error: string }).error).toContain("Daily post limit reached");
  });

  it("429 is retryable", async () => {
    const f = fakeFetch(() => [429, { error: "Rate limit exceeded. Please retry after 12 seconds." }]);
    const r = await createZernioPublisher("tiktok", "sk_k", "acc_tt", f.fn, opts).publish({ kind: "reel", ...video });
    expect(r).toMatchObject({ ok: false, retryable: true });
  });

  it("invalid key or disconnected account marks reconnect", async () => {
    for (const [status, body] of [[401, { error: "Invalid API key", code: "invalid_credentials" }], [403, { error: "Account disconnected", code: "ACCOUNT_DISCONNECTED" }]] as const) {
      const f = fakeFetch(() => [status, body]);
      const r = await createZernioPublisher("tiktok", "sk_k", "acc_tt", f.fn, opts).publish({ kind: "reel", ...video });
      expect(r).toMatchObject({ ok: false, reconnect: true, retryable: false });
    }
  });

  it("polls while tiktok is still processing", async () => {
    let polls = 0;
    const f = fakeFetch((u) => u.endsWith("/posts/ZP1")
      ? [200, created("tiktok", ++polls < 2 ? "processing" : "published", { platformPostId: "TT2" })]
      : [201, created("tiktok", "processing")]);
    const r = await createZernioPublisher("tiktok", "sk_k", "acc_tt", f.fn, opts).publish({ kind: "reel", ...video });
    expect(r).toEqual({ ok: true, remoteId: "TT2" });
    expect(polls).toBe(2);
  });

  it("platform failure found while polling is reported", async () => {
    const f = fakeFetch((u) => u.endsWith("/posts/ZP1")
      ? [200, created("tiktok", "failed", { errorMessage: "Video too short" })]
      : [201, created("tiktok", "processing")]);
    const r = await createZernioPublisher("tiktok", "sk_k", "acc_tt", f.fn, opts).publish({ kind: "reel", ...video });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect((r as { error: string }).error).toContain("Video too short");
  });
});

describe("zernio instagram", () => {
  const img = { caption: "قهوتك ☕", mediaUrls: ["https://pc/media/i"], mimeTypes: ["image/png"] };
  it("feed image has no content type", async () => {
    const f = fakeFetch(() => [201, created("instagram", "published", { platformPostId: "IG1" })]);
    const r = await createZernioPublisher("instagram", "sk", "acc_ig", f.fn, opts).publish({ kind: "post", ...img });
    expect(r).toEqual({ ok: true, remoteId: "IG1" });
    const b = f.calls[0].body as Body;
    expect(b.platforms).toEqual([{ platform: "instagram", accountId: "acc_ig" }]);
    expect(b.content).toBe("قهوتك ☕");
  });
  it("story posts as contentType story with one item and no caption", async () => {
    const f = fakeFetch(() => [201, created("instagram", "published")]);
    await createZernioPublisher("instagram", "sk", "acc_ig", f.fn, opts).publish({ kind: "story", caption: "x", mediaUrls: ["https://pc/a", "https://pc/b"], mimeTypes: ["image/png", "image/png"] });
    const b = f.calls[0].body as Body;
    expect(b.platforms[0].platformSpecificData).toEqual({ contentType: "story" });
    expect(b.mediaItems).toHaveLength(1);
    expect(b.content).toBeUndefined();
  });
  it("reel needs a video", async () => {
    const f = fakeFetch(() => [201, {}]);
    const r = await createZernioPublisher("instagram", "sk", "acc_ig", f.fn, opts).publish({ kind: "reel", ...img });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect(f.calls).toHaveLength(0);
  });
});
