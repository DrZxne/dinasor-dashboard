import type { Db } from "./db";
import type { Config } from "./config";
import { dueTargets, getPost, recordAttempt, setPostStatus, setAccountStatus, getAccount, saveAccount, getSetting, type Platform, type PublishResult } from "./repo";
import { getMedia, mediaUrl } from "./media";
import type { Publisher, PublishJob } from "../publish/types";
import { createInstagramPublisher } from "../publish/instagram";
import { createXPublisher, type XToken } from "../publish/x";
import { createZernioPublisher } from "../publish/zernio";
import { createBundlePublisher } from "../publish/bundle";
import { getCred } from "./connect";

export const LATE_LIMIT_MS = 2 * 3600_000;
export const RETRY_DELAY_MS = 5 * 60_000;
export const MAX_ATTEMPTS = 3;
export const ZERNIO_KEY_SETTING = "zernio_api_key";

export type Publishers = Partial<Record<Platform, Publisher>>;
/** Platforms a person posts by hand (phone share sheet) while no publisher is connected. Snapchat: Snap has not approved Zernio yet. */
export const MANUAL_FALLBACK: ReadonlySet<Platform> = new Set(["snapchat"]);
export const MANUAL_NOTE = "Post this from your phone: open it in the dashboard and tap Share to Snapchat";
export type RunReport = { published: number; failed: number; retrying: number; missed: number; manual: number };

const LABEL: Record<Platform, string> = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" };

/** Post status from its targets: still working → publishing; else published / partial / failed. */
function settlePost(db: Db, postId: string): void {
  const p = getPost(db, postId);
  if (!p || p.targets.length === 0) return;
  const s = p.targets.map((t) => t.status).filter((x) => x !== "manual"); // manual tasks show in "needs you"
  const status = s.length === 0 ? "published" : s.some((x) => x === "pending" || x === "publishing") ? "publishing"
    : s.every((x) => x === "published") ? "published"
    : s.some((x) => x === "published") ? "partial" : "failed";
  setPostStatus(db, postId, status);
}

/** Claims due targets atomically (pending → publishing) so a target is never handed out twice. */
function claim(db: Db, nowIso: string) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const due = dueTargets(db, nowIso).filter((t) =>
      Number(db.prepare("UPDATE post_targets SET status='publishing' WHERE post_id=? AND platform=? AND status='pending'").run(t.postId, t.platform).changes) === 1);
    for (const id of new Set(due.map((t) => t.postId))) db.prepare("UPDATE posts SET status='publishing' WHERE id=? AND status='scheduled'").run(id);
    db.exec("COMMIT");
    return due;
  } catch (e) { db.exec("ROLLBACK"); throw e; }
}

function buildJob(db: Db, cfg: Pick<Config, "publicBaseUrl">, postId: string, platform: Platform): PublishJob | string {
  const post = getPost(db, postId)!;
  const media = post.mediaIds.map((id) => getMedia(db, id));
  if (media.some((m) => !m)) return "a media file of this post is missing";
  return {
    kind: post.kind, caption: post.caption, idempotencyKey: `${postId}:${platform}`,
    mediaUrls: media.map((m) => mediaUrl(cfg, m!.id)), mimeTypes: media.map((m) => m!.mime),
  };
}

/**
 * One scheduler pass. Posts more than 2 h late that never started become `missed`;
 * due targets publish once each; retryable failures retry every 5 min up to 3 attempts.
 */
export async function runDue(db: Db, cfg: Pick<Config, "publicBaseUrl">, publishers: Publishers, now: Date): Promise<RunReport> {
  const report: RunReport = { published: 0, failed: 0, retrying: 0, missed: 0, manual: 0 };
  const cutoff = new Date(now.getTime() - LATE_LIMIT_MS).toISOString();
  report.missed = Number(db.prepare("UPDATE posts SET status='missed' WHERE status='scheduled' AND scheduled_at<?").run(cutoff).changes);

  const claimed = claim(db, now.toISOString());
  for (const t of claimed) {
    const publisher = publishers[t.platform];
    const job = buildJob(db, cfg, t.postId, t.platform);
    if (!publisher && MANUAL_FALLBACK.has(t.platform) && getAccount(db, t.platform)?.status !== "reconnect_needed") {
      db.prepare("UPDATE post_targets SET status='manual', error=? WHERE post_id=? AND platform=?").run(MANUAL_NOTE, t.postId, t.platform);
      report.manual++; settlePost(db, t.postId); continue;
    }
    let result: PublishResult;
    if (typeof job === "string") result = { ok: false, error: job, retryable: false };
    else if (!publisher) {
      const acc = getAccount(db, t.platform);
      result = { ok: false, retryable: false, error: acc ? `${LABEL[t.platform]} needs reconnecting in Settings` : `${LABEL[t.platform]} is not connected; connect it in Settings` };
    } else {
      try { result = await publisher.publish(job); } catch (e) { result = { ok: false, error: String((e as Error)?.message ?? e), retryable: true }; }
    }

    if (result.ok) { recordAttempt(db, t.postId, t.platform, result, null); report.published++; }
    else {
      if (result.reconnect) setAccountStatus(db, t.platform, "reconnect_needed");
      const retry = result.retryable && !result.reconnect && t.attempts + 1 < MAX_ATTEMPTS;
      recordAttempt(db, t.postId, t.platform, result, retry ? new Date(now.getTime() + RETRY_DELAY_MS).toISOString() : null);
      if (retry) report.retrying++; else report.failed++;
    }
    settlePost(db, t.postId);
  }
  return report;
}

/** At boot: targets left mid-publish by a crash may or may not have posted, so never resend them blindly. */
export function recoverInterrupted(db: Db): number {
  const rows = db.prepare("SELECT DISTINCT post_id FROM post_targets WHERE status='publishing'").all() as { post_id: string }[];
  const n = Number(db.prepare("UPDATE post_targets SET status='failed', next_attempt_at=NULL, error=? WHERE status='publishing'")
    .run("Interrupted while publishing (the PC restarted). Check the platform before posting again.").changes);
  for (const r of rows) settlePost(db, r.post_id);
  return n;
}

/** Publishers for every connected account. Missing ones make their targets fail with "connect it in Settings". */
export function buildPublishers(db: Db, cfg: Partial<Config>, fetchFn: typeof fetch = fetch): Publishers {
  const out: Publishers = {};
  const ok = (p: Platform) => { const a = getAccount(db, p); return a?.status === "connected" ? a : null; };
  const key = getCred(db, cfg, "zernio_api_key");
  const viaZernio = (a: ReturnType<typeof ok>) => (a?.token as { accountId?: string } | undefined)?.accountId;
  const ig = ok("instagram");
  if (ig && viaZernio(ig) && key) out.instagram = createZernioPublisher("instagram", key, viaZernio(ig)!, fetchFn);
  else if (ig && (ig.token as { accessToken?: string }).accessToken) out.instagram = createInstagramPublisher(ig, fetchFn);
  const x = ok("x");
  if (x) out.x = createXPublisher(x, fetchFn, {
    clientId: getCred(db, cfg, "x_client_id"), clientSecret: getCred(db, cfg, "x_client_secret"),
    onToken: (t: XToken) => saveAccount(db, { ...x, token: t }),
  });
  // Snapchat through bundle.social when linked there (Zernio's Snapchat is still closed beta).
  const snap = ok("snapchat");
  const bundleKey = getSetting(db, "bundle_api_key");
  const snapToken = snap?.token as { via?: string; teamId?: string } | undefined;
  if (snap && snapToken?.via === "bundle" && bundleKey && snapToken.teamId) out.snapchat = createBundlePublisher(bundleKey, snapToken.teamId, fetchFn);
  for (const p of ["tiktok", "snapchat"] as const) {
    if (out[p]) continue;
    const a = ok(p);
    const accountId = (a?.token as { accountId?: string } | undefined)?.accountId;
    if (a && key && accountId) out[p] = createZernioPublisher(p, key, accountId, fetchFn);
  }
  return out;
}
