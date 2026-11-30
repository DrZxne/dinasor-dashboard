import type { Publisher, PublishJob, PollOpts } from "./types";
import { ApiError, failure, defaultSleep } from "./types";

export const ZERNIO_API = "https://zernio.com/api/v1";
const TIKTOK_MAX = 2200, SPOTLIGHT_MAX = 160, IG_MAX = 2200, IG_CAROUSEL_MAX = 20;
export type ZernioPlatform = "instagram" | "tiktok" | "snapchat";
const DONE = new Set(["published", "failed", "cancelled"]);

type ZPlatform = { platform?: string; status?: string; platformPostId?: string; errorMessage?: string };
type ZJson = {
  post?: { _id?: string; status?: string; platforms?: ZPlatform[] };
  platformResults?: { platform?: string; status?: string; error?: string }[];
  error?: string; code?: string;
};

/**
 * TikTok and Snapchat through Zernio. Publishes immediately (`publishNow`), because our scheduler decides when.
 * TikTok consent flags are sent as true: the owner previews and approves every post in the Composer first.
 */
export function createZernioPublisher(platform: ZernioPlatform, apiKey: string, accountId: string, fetchFn: typeof fetch = fetch, opts: PollOpts = {}): Publisher {
  const sleep = opts.sleep ?? defaultSleep, pollMs = opts.pollMs ?? 5000, maxWaitMs = opts.maxWaitMs ?? 5 * 60_000;
  const name = platform === "tiktok" ? "TikTok" : platform === "instagram" ? "Instagram" : "Snapchat";

  async function api(path: string, init: { method?: string; json?: unknown; idempotencyKey?: string } = {}): Promise<{ status: number; json: ZJson }> {
    const headers: Record<string, string> = { authorization: `Bearer ${apiKey}` };
    if (init.json !== undefined) headers["content-type"] = "application/json";
    if (init.idempotencyKey) headers["idempotency-key"] = init.idempotencyKey;
    let res: Response;
    try {
      res = await fetchFn(`${ZERNIO_API}${path}`, { method: init.method ?? "GET", headers, body: init.json === undefined ? undefined : JSON.stringify(init.json) });
    } catch (e) { throw new ApiError(`network: ${(e as Error).message}`, 0); }
    const json = (await res.json().catch(() => ({}))) as ZJson;
    if (!res.ok) {
      const reconnect = res.status === 401 || json.code === "ACCOUNT_DISCONNECTED";
      const msg = reconnect && res.status === 401 ? "the Zernio API key is invalid, update it in Settings" : json.error ?? res.statusText;
      throw new ApiError(`${name} (Zernio): ${msg}${reconnect && res.status !== 401 ? `, reconnect ${name} in Zernio` : ""}`, res.status, reconnect);
    }
    return { status: res.status, json };
  }

  function validate(job: PublishJob): string | null {
    if (job.mediaUrls.length !== 1 && platform === "snapchat") return "Snapchat needs exactly one image or video";
    if (job.mediaUrls.length === 0) return `${name} needs media`;
    if (platform === "tiktok" && job.kind === "story") return "TikTok has no stories here";
    if (platform === "snapchat" && job.kind !== "story") {
      if (!job.mimeTypes[0]?.startsWith("video/")) return "Snapchat Spotlight needs a video";
      if ([...job.caption].length > SPOTLIGHT_MAX) return `Spotlight caption is ${[...job.caption].length} characters (max ${SPOTLIGHT_MAX})`;
    }
    if (platform === "tiktok" && [...job.caption].length > TIKTOK_MAX) return `TikTok caption is too long (max ${TIKTOK_MAX})`;
    if (platform === "instagram") {
      if ([...job.caption].length > IG_MAX) return `Instagram caption is too long (max ${IG_MAX})`;
      if (job.mediaUrls.length > IG_CAROUSEL_MAX) return `Instagram allows at most ${IG_CAROUSEL_MAX} items`;
      if ((job.kind === "reel" || job.kind === "video") && !job.mimeTypes[0]?.startsWith("video/")) return "Instagram Reels need a video";
    }
    return null;
  }

  function body(job: PublishJob) {
    const isVideo = job.mimeTypes.some((m) => m.startsWith("video/"));
    const mediaItems = job.mediaUrls.map((url, i) => ({ url, type: job.mimeTypes[i]?.startsWith("video/") ? "video" : job.mimeTypes[i] === "image/gif" ? "gif" : "image" }));
    // Instagram: feed image/carousel and Reels need no type; a Story is contentType "story" and uses only the first item.
    const igStory = platform === "instagram" && job.kind === "story";
    const platformSpecificData = platform === "instagram" ? (igStory ? { contentType: "story" } : undefined)
      : platform === "tiktok"
      ? { tiktokSettings: {
          privacy_level: "PUBLIC_TO_EVERYONE", allow_comment: true,
          ...(isVideo ? { allow_duet: true, allow_stitch: true } : { media_type: "photo" }),
          content_preview_confirmed: true, express_consent_given: true, draft: false,
        } }
      : { contentType: job.kind === "story" ? "story" : "spotlight" };
    const story = (platform === "snapchat" || platform === "instagram") && job.kind === "story"; // stories carry no caption
    const items = igStory ? mediaItems.slice(0, 1) : mediaItems;
    return { ...(story ? {} : { content: job.caption }), mediaItems: items, platforms: [{ platform, accountId, ...(platformSpecificData ? { platformSpecificData } : {}) }], publishNow: true };
  }

  /** Returns a PublishResult once our platform reaches a final state, or null if still in progress. */
  function settle(j: ZJson) {
    const fromResults = j.platformResults?.find((p) => p.platform === platform);
    if (fromResults?.status === "failed") return { ok: false as const, error: `${name}: ${fromResults.error ?? "failed"}`, retryable: false };
    const p = j.post?.platforms?.find((x) => x.platform === platform);
    const status = p?.status ?? j.post?.status;
    if (status === "published") return { ok: true as const, remoteId: p?.platformPostId ?? j.post!._id! };
    if (status && DONE.has(status)) return { ok: false as const, error: `${name}: ${p?.errorMessage ?? j.error ?? status}`, retryable: false };
    return null;
  }

  return {
    platform,
    async publish(job) {
      const invalid = validate(job);
      if (invalid) return { ok: false, error: invalid, retryable: false };
      try {
        const { json } = await api("/posts", { method: "POST", json: body(job), idempotencyKey: job.idempotencyKey });
        const id = json.post?._id;
        let result = settle(json);
        for (let waited = 0; !result && id && waited < maxWaitMs; waited += pollMs) {
          await sleep(pollMs);
          result = settle((await api(`/posts/${encodeURIComponent(id)}`)).json);
        }
        if (result) return result;
        if (!id) throw new ApiError(`${name} (Zernio): unexpected response`, 502);
        // TikTok can stay "publishing" for hours. Zernio owns it now; re-sending would duplicate, so treat as accepted.
        return { ok: true, remoteId: id };
      } catch (e) { return failure(e); }
    },
  };
}
