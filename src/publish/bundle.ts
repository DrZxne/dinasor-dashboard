// Snapchat through bundle.social (Snap-approved partner; Zernio's Snapchat is still in closed beta).
// Flow: upload the media from our public link → create a post due now → poll until POSTED or ERROR.
// Shapes from info.bundle.social/api-reference (upload/from-url, post create/get, platforms/snapchat), read 2026-12-01.
import type { Publisher, PublishJob, PollOpts } from "./types";
import { ApiError, failure, defaultSleep } from "./types";

export const BUNDLE_API = "https://api.bundle.social";
export const SPOTLIGHT_MAX = 160;
type BPost = { id?: string; status?: string; error?: string | null; errors?: { SNAPCHAT?: string | null } | null; externalData?: { SNAPCHAT?: { status?: string; mediaId?: string } | null } | null };

/** Small client shared by the publisher and the connect flow. */
export function bundleClient(apiKey: string, fetchFn: typeof fetch = fetch) {
  return async function call<T>(path: string, init: { method?: string; json?: unknown } = {}): Promise<T> {
    let res: Response;
    try {
      res = await fetchFn(`${BUNDLE_API}${path}`, { method: init.method ?? "GET", headers: { "x-api-key": apiKey, ...(init.json !== undefined ? { "content-type": "application/json" } : {}) }, body: init.json === undefined ? undefined : JSON.stringify(init.json) });
    } catch (e) { throw new ApiError(`network: ${(e as Error).message}`, 0); }
    const j = (await res.json().catch(() => ({}))) as T & { message?: string | string[]; error?: string };
    if (!res.ok) {
      const msg = Array.isArray(j.message) ? j.message.join("; ") : j.message ?? j.error ?? res.statusText;
      if (res.status === 401 || res.status === 403) throw new ApiError("Snapchat (bundle.social): the API key was refused, update it in Settings", res.status, true);
      throw new ApiError(`Snapchat (bundle.social): ${msg}`, res.status);
    }
    return j;
  };
}

export function createBundlePublisher(apiKey: string, teamId: string, fetchFn: typeof fetch = fetch, opts: PollOpts = {}): Publisher {
  const sleep = opts.sleep ?? defaultSleep, pollMs = opts.pollMs ?? 5000, maxWaitMs = opts.maxWaitMs ?? 5 * 60_000;
  const call = bundleClient(apiKey, fetchFn);

  function validate(job: PublishJob): string | null {
    if (job.mediaUrls.length !== 1) return "Snapchat needs exactly one image or video";
    if (job.kind !== "story") {
      if (!job.mimeTypes[0]?.startsWith("video/")) return "Snapchat Spotlight needs a video";
      if ([...job.caption].length > SPOTLIGHT_MAX) return `Spotlight caption is ${[...job.caption].length} characters (max ${SPOTLIGHT_MAX})`;
    }
    return null;
  }

  function settle(p: BPost) {
    if (p.status === "POSTED" || p.externalData?.SNAPCHAT?.status === "PUBLISHED") return { ok: true as const, remoteId: p.externalData?.SNAPCHAT?.mediaId ?? p.id! };
    if (p.status === "ERROR" || p.status === "DELETED") {
      const reconnect = /disconnect|reconnect|unauthori[sz]ed|token/i.test(`${p.errors?.SNAPCHAT ?? ""} ${p.error ?? ""}`);
      return { ok: false as const, error: `Snapchat: ${p.errors?.SNAPCHAT ?? p.error ?? "failed"}${reconnect ? ", reconnect Snapchat in Settings" : ""}`, retryable: false, reconnect: reconnect || undefined };
    }
    return null;
  }

  return {
    platform: "snapchat",
    async publish(job) {
      const invalid = validate(job);
      if (invalid) return { ok: false, error: invalid, retryable: false };
      let upload: { id?: string };
      try { upload = await call<{ id?: string }>("/api/v1/upload/from-url", { method: "POST", json: { teamId, url: job.mediaUrls[0] } }); }
      catch (e) { return failure(e); } // nothing posted yet: safe to retry
      if (!upload.id) return { ok: false, error: "Snapchat (bundle.social): the upload returned no id", retryable: true };
      const story = job.kind === "story";
      let post: BPost;
      try {
        post = await call<BPost>("/api/v1/post/", { method: "POST", json: {
          teamId, title: (job.idempotencyKey ?? "Dinasor").slice(0, 80), postDate: new Date().toISOString(), status: "SCHEDULED", socialAccountTypes: ["SNAPCHAT"],
          data: { SNAPCHAT: story ? { type: "STORY", uploadIds: [upload.id] } : { type: "SPOTLIGHT", uploadIds: [upload.id], description: job.caption } },
        } });
      } catch (e) {
        // bundle.social has no idempotency key: if the request may have arrived, don't resend it automatically.
        const f = failure(e);
        return e instanceof ApiError && e.status === 0 ? { ...f, retryable: false, error: `${f.error}. Check Snapchat before posting again.` } : f;
      }
      if (!post.id) return { ok: false, error: "Snapchat (bundle.social): unexpected response", retryable: false };
      try {
        let result = settle(post);
        for (let waited = 0; !result && waited < maxWaitMs; waited += pollMs) {
          await sleep(pollMs);
          result = settle(await call<BPost>(`/api/v1/post/${encodeURIComponent(post.id)}`));
        }
        // Still processing after the wait: bundle.social owns it now; re-sending would post twice.
        return result ?? { ok: true, remoteId: post.id };
      } catch { return { ok: true, remoteId: post.id }; }
    },
  };
}
