// Thin Zernio REST client for inbox and analytics (publishing lives in src/publish/zernio.ts).
// Shapes confirmed against docs.zernio.com and live responses on 2026-11-30.
import { ZERNIO_API } from "../publish/zernio";

export type ZComment = { id: string; message: string; createdTime: string; from?: { id?: string; name?: string; username?: string; isOwner?: boolean }; replies?: ZComment[]; parentId?: string; canReply?: boolean;
  /** isLiked is only reported by TikTok (and Facebook); elsewhere false means "unknown". */
  isHidden?: boolean; isLiked?: boolean };
export type ZCommentedPost = { id: string; platform: string; accountId: string; content?: string; permalink?: string; picture?: string; createdTime: string; commentCount?: number };
export type ZConversation = { id: string; platform: string; accountId: string; participantName?: string; participantUsername?: string; participantId?: string; whatsappUsername?: string; lastMessage?: string; updatedTime?: string; url?: string };
export type ZAccount = { _id: string; platform: string; username?: string; displayName?: string; isActive?: boolean; needsReconnection?: boolean; selectedPhoneNumber?: unknown; phoneNumber?: unknown; verifiedName?: string };
export type ZAttachment = { type?: string; url?: string; payload?: { url?: string } };
export type ZMessage = { id: string; conversationId: string; message?: string; direction: "incoming" | "outgoing"; senderName?: string; createdAt: string; attachments?: ZAttachment[] };
export type ZAnalyticsPost = { _id: string; content?: string; publishedAt?: string; platform: string; platformPostUrl?: string; isExternal?: boolean; thumbnailUrl?: string; mediaType?: string;
  analytics?: { views?: number; likes?: number; comments?: number; shares?: number; saves?: number; impressions?: number; reach?: number } };

export type ZInsights = { metrics?: Record<string, { total?: number; values?: { date: string; value: number }[] }>; unavailableMetrics?: { metric: string; reason?: string }[] };

export class ZernioApiError extends Error { constructor(message: string, public status: number) { super(message); } }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function zernioApi(apiKey: string, fetchFn: typeof fetch = fetch, sleep: (ms: number) => Promise<unknown> = wait) {
  async function call<T>(path: string, init: { method?: string; json?: unknown; idempotencyKey?: string } = {}): Promise<T> {
    const headers: Record<string, string> = { authorization: `Bearer ${apiKey}` };
    if (init.json !== undefined) headers["content-type"] = "application/json";
    if (init.idempotencyKey) headers["idempotency-key"] = init.idempotencyKey;
    let res!: Response;
    // Free tier allows 60 requests/minute: on 429 wait what Zernio asks (max 30 s) and try again, up to 3 times.
    for (let attempt = 0; attempt < 4; attempt++) {
      res = await fetchFn(`${ZERNIO_API}${path}`, { method: init.method ?? "GET", headers, body: init.json === undefined ? undefined : JSON.stringify(init.json) });
      if (res.status !== 429 || attempt === 3) break;
      await sleep(Math.min(30, Number(res.headers.get("retry-after")) || 5) * 1000);
    }
    const j = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new ZernioApiError(`Zernio: ${(j as { error?: string }).error ?? res.statusText}`, res.status);
    return j;
  }
  const q = (o: Record<string, string | number | undefined>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();
  return {
    commentedPosts: (accountId: string, limit = 10) =>
      call<{ data: ZCommentedPost[] }>(`/inbox/comments?${q({ accountId, limit, sortBy: "date", sortOrder: "desc" })}`).then((r) => r.data ?? []),
    comments: (postId: string, accountId: string) =>
      call<{ comments: ZComment[] }>(`/inbox/comments/${encodeURIComponent(postId)}?${q({ accountId, limit: 50 })}`).then((r) => r.comments ?? []),
    replyComment: (postId: string, accountId: string, commentId: string, message: string, idempotencyKey?: string) =>
      call<{ data?: { commentId?: string } }>(`/inbox/comments/${encodeURIComponent(postId)}`, { method: "POST", json: { accountId, commentId, message }, idempotencyKey }),
    hideComment: (postId: string, accountId: string, commentId: string) =>
      call(`/inbox/comments/${encodeURIComponent(postId)}/${encodeURIComponent(commentId)}/hide`, { method: "POST", json: { accountId } }),
    unhideComment: (postId: string, accountId: string, commentId: string) =>
      call(`/inbox/comments/${encodeURIComponent(postId)}/${encodeURIComponent(commentId)}/hide?${q({ accountId })}`, { method: "DELETE" }),
    likeComment: (postId: string, accountId: string, commentId: string) =>
      call(`/inbox/comments/${encodeURIComponent(postId)}/${encodeURIComponent(commentId)}/like`, { method: "POST", json: { accountId } }),
    unlikeComment: (postId: string, accountId: string, commentId: string) =>
      call(`/inbox/comments/${encodeURIComponent(postId)}/${encodeURIComponent(commentId)}/like?${q({ accountId })}`, { method: "DELETE" }),
    deleteComment: (postId: string, accountId: string, commentId: string) =>
      call(`/inbox/comments/${encodeURIComponent(postId)}?${q({ accountId, commentId })}`, { method: "DELETE" }),
    /** TikTok only (Business connection), top-level comments. */
    pinComment: (postId: string, accountId: string, commentId: string) =>
      call(`/inbox/comments/${encodeURIComponent(postId)}/${encodeURIComponent(commentId)}/pin`, { method: "POST", json: { accountId } }),
    unpinComment: (postId: string, accountId: string, commentId: string) =>
      call(`/inbox/comments/${encodeURIComponent(postId)}/${encodeURIComponent(commentId)}/pin?${q({ accountId })}`, { method: "DELETE" }),
    /** Instagram/Facebook: one DM to the commenter per comment, within 7 days. */
    privateReply: (postId: string, accountId: string, commentId: string, message: string, idempotencyKey?: string) =>
      call<{ messageId?: string }>(`/inbox/comments/${encodeURIComponent(postId)}/${encodeURIComponent(commentId)}/private-reply`, { method: "POST", json: { accountId, message }, idempotencyKey }),
    conversations: (accountId: string, updatedSince?: string) =>
      call<{ data: ZConversation[] }>(`/inbox/conversations?${q({ accountId, updatedSince, limit: 50 })}`).then((r) => r.data ?? []),
    messages: (conversationId: string, accountId: string, limit = 20) =>
      call<{ messages: ZMessage[] }>(`/inbox/conversations/${encodeURIComponent(conversationId)}/messages?${q({ accountId, limit, sortOrder: "desc" })}`).then((r) => r.messages ?? []),
    sendMessage: (conversationId: string, accountId: string, message: string, idempotencyKey?: string) =>
      call<{ data?: { messageId?: string } }>(`/inbox/conversations/${encodeURIComponent(conversationId)}/messages`, { method: "POST", json: { accountId, message }, idempotencyKey }),
    accounts: () => call<{ accounts: ZAccount[] }>(`/accounts`).then((r) => r.accounts ?? []),
    /** Registers a webhook (docs.zernio.com/webhooks/create-webhook-settings). */
    createWebhook: (w: { name: string; url: string; events: string[]; accountIds?: string[] }) =>
      call<{ _id?: string; id?: string; webhook?: { _id?: string; id?: string } }>(`/webhooks/settings`, { method: "POST", json: { ...w, isActive: true } }),
    analytics: (accountId: string, fromDate: string, toDate: string, page = 1) =>
      call<{ posts: ZAnalyticsPost[]; pagination?: { page: number; limit: number; total: number } }>(`/analytics?${q({ accountId, fromDate, toDate, source: "all", limit: 100, page })}`),
    /** The platform's own account figures (docs.zernio.com/analytics/get-{instagram,tiktok}-account-insights).
     *  Ranges: at most 90 days (toDate - fromDate <= 89 on Instagram, 88 on TikTok). Instagram views only come as a range total. */
    accountInsights: (platform: "instagram" | "tiktok", accountId: string, metrics: string[], fromDate: string, toDate: string, metricType: "total_value" | "time_series") =>
      call<ZInsights>(`/analytics/${platform}/account-insights?${q({ accountId, metrics: metrics.join(","), fromDate, toDate, metricType })}`),
    followers: (accountIds: string[]) =>
      call<{ accounts: { _id: string; platform: string; currentFollowers?: number }[] }>(`/accounts/follower-stats?${q({ accountIds: accountIds.join(",") })}`).then((r) => r.accounts ?? []),
  };
}
export type ZernioApi = ReturnType<typeof zernioApi>;
