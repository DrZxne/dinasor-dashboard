import { describe, it, expect } from "vitest";
import { createXPublisher } from "@/publish/x";
import { targetsFor } from "@/lib/repo";
import { fakeFetch } from "./helpers";

const account = { platform: "x" as const, handle: "dinasorapp", status: "connected" as const, token: { accessToken: "OLD", refreshToken: "R1" } };
const opts = { sleep: async () => {}, pollMs: 1, maxWaitMs: 50, clientId: "CID", clientSecret: "CSEC" };
const img = { caption: "قهوتك اليوم ☕", mediaUrls: ["https://pc.ts.net:8443/media/a"], mimeTypes: ["image/png"] };
const isApi = (u: string, path: string) => u.startsWith("https://api.x.com/2" + path);
const auth = (init: RequestInit) => new Headers(init.headers).get("authorization");

describe("x publisher", () => {
  it("posts text with image", async () => {
    const f = fakeFetch((u) => isApi(u, "/media/upload") ? [200, { data: { id: "M1" } }] : isApi(u, "/tweets") ? [201, { data: { id: "T1" } }] : [200, {}]);
    const r = await createXPublisher(account, f.fn, opts).publish({ kind: "post", ...img });
    expect(r).toEqual({ ok: true, remoteId: "T1" });
    expect(f.calls[0].url).toBe(img.mediaUrls[0]); // downloads our own media first
    const up = f.calls.find((c) => isApi(c.url, "/media/upload"))!;
    expect((up.body as FormData).get("media_category")).toBe("tweet_image");
    expect(f.calls.at(-1)!.body).toEqual({ text: img.caption, media: { media_ids: ["M1"] } });
  });

  it("uploads video in chunks and waits for processing", async () => {
    let polls = 0;
    const f = fakeFetch((u) => {
      if (isApi(u, "/media/upload/initialize")) return [200, { data: { id: "V1" } }];
      if (u.endsWith("/append")) return [200, {}];
      if (u.endsWith("/finalize")) return [200, { data: { id: "V1", processing_info: { state: "pending" } } }];
      if (isApi(u, "/media/upload?command=STATUS")) return [200, { data: { id: "V1", processing_info: { state: ++polls < 2 ? "in_progress" : "succeeded" } } }];
      if (isApi(u, "/tweets")) return [201, { data: { id: "T2" } }];
      return [200, { bytes: "x".repeat(10) }];
    });
    const r = await createXPublisher(account, f.fn, opts).publish({ kind: "reel", caption: "v", mediaUrls: ["https://pc/media/v"], mimeTypes: ["video/mp4"] });
    expect(r).toEqual({ ok: true, remoteId: "T2" });
    const init = f.calls.find((c) => isApi(c.url, "/media/upload/initialize"))!;
    expect(init.body).toMatchObject({ media_type: "video/mp4", media_category: "tweet_video" });
    expect((init.body as { total_bytes: number }).total_bytes).toBeGreaterThan(0);
    expect(polls).toBe(2);
    expect(f.calls.at(-1)!.body).toEqual({ text: "v", media: { media_ids: ["V1"] } });
  });

  it("refreshes token once on 401 then succeeds", async () => {
    const saved: unknown[] = [];
    const f = fakeFetch((u, init) => {
      if (isApi(u, "/oauth2/token")) return [200, { access_token: "NEW", refresh_token: "R2", expires_in: 7200 }];
      if (isApi(u, "/tweets")) return auth(init) === "Bearer NEW" ? [201, { data: { id: "T3" } }] : [401, { title: "Unauthorized" }];
      return [200, {}];
    });
    const r = await createXPublisher(account, f.fn, { ...opts, onToken: (t) => { saved.push(t); } }).publish({ kind: "post", caption: "hi", mediaUrls: [], mimeTypes: [] });
    expect(r).toEqual({ ok: true, remoteId: "T3" });
    const refresh = f.calls.find((c) => isApi(c.url, "/oauth2/token"))!;
    expect(refresh.body).toMatchObject({ grant_type: "refresh_token", refresh_token: "R1" });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ accessToken: "NEW", refreshToken: "R2" });
  });

  it("second 401 marks reconnect_needed", async () => {
    let refreshes = 0;
    const f = fakeFetch((u) => {
      if (isApi(u, "/oauth2/token")) { refreshes++; return [200, { access_token: "NEW", refresh_token: "R2" }]; }
      return [401, { title: "Unauthorized", detail: "Unauthorized" }];
    });
    const r = await createXPublisher(account, f.fn, opts).publish({ kind: "post", caption: "hi", mediaUrls: [], mimeTypes: [] });
    expect(r).toMatchObject({ ok: false, reconnect: true, retryable: false });
    expect(refreshes).toBe(1);
  });

  it("revoked refresh token marks reconnect_needed", async () => {
    const f = fakeFetch((u) => isApi(u, "/oauth2/token") ? [400, { error: "invalid_request", error_description: "Value passed for the token was invalid." }] : [401, {}]);
    const r = await createXPublisher(account, f.fn, opts).publish({ kind: "post", caption: "hi", mediaUrls: [], mimeTypes: [] });
    expect(r).toMatchObject({ ok: false, reconnect: true, retryable: false });
  });

  it("caption over 280 chars fails before any API call", async () => {
    const f = fakeFetch(() => [200, {}]);
    const r = await createXPublisher(account, f.fn, opts).publish({ kind: "post", caption: "ق".repeat(281), mediaUrls: [], mimeTypes: [] });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect(f.calls).toHaveLength(0);
  });

  it("5xx and 429 are retryable", async () => {
    for (const status of [503, 429]) {
      const f = fakeFetch((u) => isApi(u, "/tweets") ? [status, { title: "busy" }] : [200, {}]);
      const r = await createXPublisher(account, f.fn, opts).publish({ kind: "post", caption: "hi", mediaUrls: [], mimeTypes: [] });
      expect(r).toMatchObject({ ok: false, retryable: true });
    }
  });

  it("stories are skipped for X (target not created)", async () => {
    expect(targetsFor("story")).not.toContain("x");
    const f = fakeFetch(() => [200, {}]);
    const r = await createXPublisher(account, f.fn, opts).publish({ kind: "story", ...img });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect(f.calls).toHaveLength(0);
  });
});
