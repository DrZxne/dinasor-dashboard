import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { updateCampaign, type CampaignInput } from "@/lib/publishing";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const b = await body<Partial<CampaignInput> & { archived?: boolean }>(req);
  return route("editor", (u) => ({ campaign: updateCampaign(runtime().db, Number(id), b, u) }));
}
