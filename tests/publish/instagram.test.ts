import { describe, it, expect } from "vitest";
import { createInstagramPublisher } from "@/publish/instagram";
import { fakeFetch } from "./helpers";

const account = { platform: "instagram" as const, handle: "dinasorapp", status: "connected" as const, token: { accessToken: "T", userId: "17841" } };
const opts = { sleep: async () => {}, pollMs: 1, maxWaitMs: 50 };
const img = { caption: "hi", mediaUrls: ["https://x/media/a"], mimeTypes: ["image/png"] };

describe("instagram publisher", () => {
  it("publishes single image", async () => {
    const f = fakeFetch((u) => u.endsWith("/media_publish") ? [200, { id: "POST1" }] : u.includes("fields=status_code") ? [200, { status_code: "FINISHED" }] : [200, { id: "C1" }]);
    const r = await createInstagramPublisher(account, f.fn, opts).publish({ kind: "post", ...img });
    expect(r).toEqual({ ok: true, remoteId: "POST1" });
    expect(f.calls[0].url).toMatch(/graph\.instagram\.com\/v\d+\.\d\/17841\/media$/);
    expect(f.calls[0].body).toMatchObject({ image_url: "https://x/media/a", caption: "hi" });
    expect(f.calls.at(-1)!.body).toMatchObject({ creation_id: "C1" });
  });
  it("publishes story with STORIES type and no caption", async () => {
    const f = fakeFetch((u) => u.endsWith("/media_publish") ? [200, { id: "S1" }] : u.includes("fields=status_code") ? [200, { status_code: "FINISHED" }] : [200, { id: "C2" }]);
    await createInstagramPublisher(account, f.fn, opts).publish({ kind: "story", ...img });
    expect(f.calls[0].body).toMatchObject({ media_type: "STORIES", image_url: "https://x/media/a" });
    expect((f.calls[0].body as Record<string, unknown>).caption).toBeUndefined();
  });
  it("waits for video container FINISHED", async () => {
    let polls = 0;
    const f = fakeFetch((u) => {
      if (u.endsWith("/media_publish")) return [200, { id: "R1" }];
      if (u.includes("fields=status_code")) return [200, { status_code: ++polls < 3 ? "IN_PROGRESS" : "FINISHED" }];
      return [200, { id: "C3" }];
    });
    const r = await createInstagramPublisher(account, f.fn, opts).publish({ kind: "reel", caption: "v", mediaUrls: ["https://x/media/v"], mimeTypes: ["video/mp4"] });
    expect(r.ok).toBe(true); expect(polls).toBe(3);
    expect(f.calls[0].body).toMatchObject({ media_type: "REELS", video_url: "https://x/media/v" });
  });
  it("container ERROR returns failure with platform message, retryable false", async () => {
    const f = fakeFetch((u) => u.includes("fields=status_code") ? [200, { status_code: "ERROR", status: "Video too short" }] : [200, { id: "C4" }]);
    const r = await createInstagramPublisher(account, f.fn, opts).publish({ kind: "reel", caption: "", mediaUrls: ["https://x/v"], mimeTypes: ["video/mp4"] });
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect((r as { error: string }).error).toContain("Video too short");
  });
  it("401 marks reconnect_needed", async () => {
    const f = fakeFetch(() => [401, { error: { message: "Error validating access token", code: 190 } }]);
    const r = await createInstagramPublisher(account, f.fn, opts).publish({ kind: "post", ...img });
    expect(r).toMatchObject({ ok: false, reconnect: true, retryable: false });
  });
  it("5xx is retryable", async () => {
    const f = fakeFetch(() => [503, { error: { message: "busy" } }]);
    const r = await createInstagramPublisher(account, f.fn, opts).publish({ kind: "post", ...img });
    expect(r).toMatchObject({ ok: false, retryable: true });
  });
  it("carousel creates children then a CAROUSEL container", async () => {
    let n = 0;
    const f = fakeFetch((u) => u.endsWith("/media_publish") ? [200, { id: "P" }] : u.includes("fields=status_code") ? [200, { status_code: "FINISHED" }] : [200, { id: `C${++n}` }]);
    await createInstagramPublisher(account, f.fn, opts).publish({ kind: "post", caption: "c", mediaUrls: ["https://x/1", "https://x/2"], mimeTypes: ["image/png", "image/png"] });
    expect(f.calls[0].body).toMatchObject({ is_carousel_item: "true" });
    const parent = f.calls.find((c) => (c.body as Record<string, unknown>)?.media_type === "CAROUSEL")!;
    expect((parent.body as Record<string, unknown>).children).toBe("C1,C2");
  });
});
