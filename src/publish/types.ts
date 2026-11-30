export type { Platform, PostKind, PublishResult, Account } from "../lib/repo";
import type { Platform, PostKind, PublishResult } from "../lib/repo";

/** idempotencyKey: stable per post+platform (e.g. `${postId}:${platform}`) so a retry never double-posts where the API supports it. */
export type PublishJob = { kind: PostKind; caption: string; mediaUrls: string[]; mimeTypes: string[]; idempotencyKey?: string };
export interface Publisher { platform: Platform; publish(job: PublishJob): Promise<PublishResult> }
export type PollOpts = { sleep?: (ms: number) => Promise<void>; pollMs?: number; maxWaitMs?: number };

export class ApiError extends Error {
  constructor(message: string, public status: number, public reconnect = false) { super(message); }
  get retryable() { return !this.reconnect && (this.status >= 500 || this.status === 429 || this.status === 0); }
}
export const failure = (e: unknown) => e instanceof ApiError
  ? { ok: false as const, error: e.message, reconnect: e.reconnect || undefined, retryable: e.retryable }
  : { ok: false as const, error: String((e as Error)?.message ?? e), retryable: true };
export const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
