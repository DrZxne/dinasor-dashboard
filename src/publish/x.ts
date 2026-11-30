import type { Account, Publisher, PublishJob, PollOpts } from "./types";
import { ApiError, failure, defaultSleep } from "./types";

export const X_API = "https://api.x.com/2";
export const X_MAX_CHARS = 280;
const CHUNK = 4 * 1024 * 1024; // X allows up to 5 MB per APPEND; stay under it.

export type XToken = { accessToken: string; refreshToken?: string; expiresAt?: string };
export type XOpts = PollOpts & {
  clientId?: string; clientSecret?: string;
  /** Called after a refresh so the caller can persist the new tokens (X rotates refresh tokens). */
  onToken?: (t: XToken) => void | Promise<void>;
};

type XJson = {
  data?: { id?: string; processing_info?: { state?: string; check_after_secs?: number; error?: { message?: string } } };
  title?: string; detail?: string; errors?: { message?: string }[]; error?: string; error_description?: string;
  access_token?: string; refresh_token?: string; expires_in?: number;
};
const xMessage = (j: XJson, fallback: string) => j.detail ?? j.errors?.[0]?.message ?? j.error_description ?? j.title ?? fallback;

/** X counts most characters as 1 (Arabic included); CJK/emoji weighting is ignored here as a safe approximation. */
export const xLength = (text: string) => [...text].length;

export function createXPublisher(account: Account, fetchFn: typeof fetch = fetch, opts: XOpts = {}): Publisher {
  let tok = { ...(account.token as XToken) };
  const sleep = opts.sleep ?? defaultSleep, pollMs = opts.pollMs ?? 5000, maxWaitMs = opts.maxWaitMs ?? 5 * 60_000;
  let refreshed = false;

  async function refresh(): Promise<boolean> {
    if (refreshed || !tok.refreshToken || !opts.clientId) return false;
    refreshed = true;
    const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: tok.refreshToken });
    const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
    if (opts.clientSecret) headers.authorization = `Basic ${Buffer.from(`${opts.clientId}:${opts.clientSecret}`).toString("base64")}`;
    else body.set("client_id", opts.clientId);
    let res: Response;
    try { res = await fetchFn(`${X_API}/oauth2/token`, { method: "POST", headers, body }); } catch (e) { throw new ApiError(`network: ${(e as Error).message}`, 0); }
    const j = (await res.json().catch(() => ({}))) as XJson;
    if (res.status >= 500) throw new ApiError(`X: ${xMessage(j, res.statusText)}`, res.status);
    if (!res.ok || !j.access_token) return false; // refresh token revoked or expired
    tok = {
      accessToken: j.access_token, refreshToken: j.refresh_token ?? tok.refreshToken,
      expiresAt: j.expires_in ? new Date(Date.now() + j.expires_in * 1000).toISOString() : undefined,
    };
    await opts.onToken?.(tok);
    return true;
  }

  /** Authenticated X API call. Refreshes the token once on 401, then reports reconnect. */
  async function api(path: string, init: { method?: string; json?: unknown; form?: FormData } = {}): Promise<XJson> {
    for (;;) {
      const headers: Record<string, string> = { authorization: `Bearer ${tok.accessToken}` };
      let body: BodyInit | undefined;
      if (init.json !== undefined) { headers["content-type"] = "application/json"; body = JSON.stringify(init.json); }
      else if (init.form) body = init.form;
      let res: Response;
      try { res = await fetchFn(`${X_API}${path}`, { method: init.method ?? "POST", headers, body }); } catch (e) { throw new ApiError(`network: ${(e as Error).message}`, 0); }
      const j = (await res.json().catch(() => ({}))) as XJson;
      if (res.status === 401) {
        if (await refresh()) continue;
        throw new ApiError("X: the connection expired, reconnect X in Settings", 401, true);
      }
      if (!res.ok) throw new ApiError(`X: ${xMessage(j, res.statusText)}`, res.status);
      return j;
    }
  }

  async function download(url: string): Promise<Uint8Array<ArrayBuffer>> {
    let res: Response;
    try { res = await fetchFn(url); } catch (e) { throw new ApiError(`network: ${(e as Error).message}`, 0); }
    if (!res.ok) throw new ApiError(`could not read media ${url} (${res.status})`, res.status >= 500 ? res.status : 400);
    return new Uint8Array(await res.arrayBuffer());
  }

  async function waitProcessed(id: string, info: NonNullable<XJson["data"]>["processing_info"]) {
    let waited = 0;
    while (info && info.state !== "succeeded") {
      if (info.state === "failed") throw new ApiError(`X rejected the media: ${info.error?.message ?? "processing failed"}`, 400);
      if (waited >= maxWaitMs) throw new ApiError("X is still processing the media (timed out)", 504);
      const wait = info.check_after_secs ? info.check_after_secs * 1000 : pollMs;
      await sleep(wait); waited += wait;
      info = (await api(`/media/upload?command=STATUS&media_id=${encodeURIComponent(id)}`, { method: "GET" })).data?.processing_info;
    }
  }

  async function upload(url: string, mime: string): Promise<string> {
    const bytes = await download(url);
    if (!mime.startsWith("video/")) {
      const form = new FormData();
      form.set("media", new Blob([bytes], { type: mime }));
      form.set("media_category", mime === "image/gif" ? "tweet_gif" : "tweet_image");
      const j = await api("/media/upload", { form });
      await waitProcessed(j.data!.id!, j.data?.processing_info);
      return j.data!.id!;
    }
    const id = (await api("/media/upload/initialize", { json: { media_type: mime, total_bytes: bytes.length, media_category: "tweet_video" } })).data!.id!;
    for (let i = 0, seg = 0; i < bytes.length; i += CHUNK, seg++) {
      const form = new FormData();
      form.set("segment_index", String(seg));
      form.set("media", new Blob([bytes.subarray(i, i + CHUNK)], { type: "application/octet-stream" }));
      await api(`/media/upload/${encodeURIComponent(id)}/append`, { form });
    }
    const fin = await api(`/media/upload/${encodeURIComponent(id)}/finalize`);
    await waitProcessed(id, fin.data?.processing_info);
    return id;
  }

  function validate(job: PublishJob): string | null {
    if (job.kind === "story") return "X has no stories";
    if (xLength(job.caption) > X_MAX_CHARS) return `X caption is ${xLength(job.caption)} characters (max ${X_MAX_CHARS})`;
    const videos = job.mimeTypes.filter((m) => m.startsWith("video/")).length;
    if (videos > 1 || (videos === 1 && job.mediaUrls.length > 1)) return "X allows one video per post, without images";
    if (job.mediaUrls.length > 4) return "X allows at most 4 images per post";
    return null;
  }

  return {
    platform: "x",
    async publish(job) {
      const invalid = validate(job);
      if (invalid) return { ok: false, error: invalid, retryable: false };
      try {
        const mediaIds: string[] = [];
        for (let i = 0; i < job.mediaUrls.length; i++) mediaIds.push(await upload(job.mediaUrls[i], job.mimeTypes[i]));
        const t = await api("/tweets", { json: { text: job.caption, ...(mediaIds.length ? { media: { media_ids: mediaIds } } : {}) } });
        return { ok: true, remoteId: t.data!.id! };
      } catch (e) { return failure(e); }
    },
  };
}
