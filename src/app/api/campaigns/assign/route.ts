import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { setCampaign } from "@/lib/publishing";

/** { postId? | remoteId?, campaignId: number | null } */
export async function POST(req: Request) {
  const b = await body<{ postId?: string; remoteId?: string; campaignId?: number | null }>(req);
  return route("editor", (u) => setCampaign(runtime().db, { postId: b.postId, remoteId: b.remoteId }, b.campaignId ? Number(b.campaignId) : null, u));
}
