import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { createCampaign, listCampaigns, type CampaignInput } from "@/lib/publishing";

export const GET = () => route("viewer", () => ({ campaigns: listCampaigns(runtime().db) }));
export async function POST(req: Request) {
  const b = await body<CampaignInput>(req);
  return route("editor", (u) => ({ campaign: createCampaign(runtime().db, b, u) }));
}
