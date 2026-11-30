import type { Account, Publisher, PublishJob, PollOpts } from "./types";
import { ApiError, failure, defaultSleep } from "./types";

export const IG_API = "https://graph.instagram.com/v24.0"; // Meta keeps versions ~2 years; bump when Meta deprecates.
type IgToken = { accessToken: string; userId: string; expiresAt?: string };

export function createInstagramPublisher(account: Account, fetchFn: typeof fetch = fetch, opts: PollOpts = {}): Publisher {
  const tok = account.token as IgToken;
  const sleep = opts.sleep ?? defaultSleep, pollMs = opts.pollMs ?? 5000, maxWaitMs = opts.maxWaitMs ?? 5 * 60_000;

  async function call(path: string, params: Record<string, string | boolean | undefined>, method = "POST") {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v));
    const url = method === "GET" ? `${IG_API}${path}${path.includes("?") ? "&" : "?"}access_token=${tok.accessToken}` : `${IG_API}${path}`;
    if (method !== "GET") body.set("access_token", tok.accessToken);
    let res: Response;
    try { res = await fetchFn(url, method === "GET" ? {} : { method, body }); } catch (e) { throw new ApiError(`network: ${(e as Error).message}`, 0); }
    const json = (await res.json().catch(() => ({}))) as { id?: string; status_code?: string; status?: string; error?: { message?: string; code?: number } };
    if (!res.ok) {
      const reconnect = res.status === 401 || json.error?.code === 190;
      throw new ApiError(`Instagram: ${json.error?.message ?? res.statusText}`, res.status, reconnect);
    }
    return json;
  }

  async function waitReady(id: string) {
    for (let waited = 0; ; waited += pollMs) {
      const s = await call(`/${id}?fields=status_code,status`, {}, "GET");
      if (s.status_code === "FINISHED") return;
      if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new ApiError(`Instagram rejected the media: ${s.status ?? s.status_code}`, 400);
      if (waited >= maxWaitMs) throw new ApiError("Instagram is still processing the media (timed out)", 504);
      await sleep(pollMs);
    }
  }

  const isVideo = (mime: string) => mime.startsWith("video/");

  async function container(job: PublishJob): Promise<string> {
    const u = tok.userId;
    if (job.kind === "story") {
      const v = isVideo(job.mimeTypes[0]);
      return (await call(`/${u}/media`, { media_type: "STORIES", [v ? "video_url" : "image_url"]: job.mediaUrls[0] })).id!;
    }
    if (job.kind === "reel" || job.kind === "video") {
      return (await call(`/${u}/media`, { media_type: "REELS", video_url: job.mediaUrls[0], caption: job.caption })).id!;
    }
    if (job.mediaUrls.length > 1) {
      const children: string[] = [];
      for (let i = 0; i < job.mediaUrls.length; i++) {
        const v = isVideo(job.mimeTypes[i]);
        const c = (await call(`/${u}/media`, { is_carousel_item: true, ...(v ? { media_type: "VIDEO", video_url: job.mediaUrls[i] } : { image_url: job.mediaUrls[i] }) })).id!;
        await waitReady(c); children.push(c);
      }
      return (await call(`/${u}/media`, { media_type: "CAROUSEL", children: children.join(","), caption: job.caption })).id!;
    }
    return (await call(`/${u}/media`, { image_url: job.mediaUrls[0], caption: job.caption })).id!;
  }

  return {
    platform: "instagram",
    async publish(job) {
      try {
        const id = await container(job);
        await waitReady(id);
        const p = await call(`/${tok.userId}/media_publish`, { creation_id: id });
        return { ok: true, remoteId: p.id! };
      } catch (e) { return failure(e); }
    },
  };
}
