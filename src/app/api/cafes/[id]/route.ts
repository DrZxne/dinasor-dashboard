import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { updateCafe, findLogo } from "@/lib/cafes";
import { getMedia } from "@/lib/media";

type Ctx = { params: Promise<{ id: string }> };

/** City, Instagram username or an uploaded logo: { city?, instagram?, logoMediaId? } (null clears). */
export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const b = await body<{ city?: string | null; instagram?: string | null; logoMediaId?: string | null }>(req);
  return route("editor", (u) => {
    const { db } = runtime();
    if (b.logoMediaId && !getMedia(db, b.logoMediaId)?.mime.startsWith("image/")) throw new Error("Upload a picture for the logo");
    return { cafe: updateCafe(db, Number(id), b, u) };
  });
}
/** Find the real logo: the logo link in the sheet, or the café's Instagram profile picture. */
export async function POST(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return route("editor", async (u) => {
    const { db, cfg } = runtime();
    return { cafe: await findLogo(db, cfg.dataDir, Number(id), u) };
  });
}
