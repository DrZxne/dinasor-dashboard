import { route } from "@/lib/api";
import { services } from "@/lib/services";
import { chatThread } from "@/lib/engage";

type Ctx = { params: Promise<{ id: string }> };

/** The whole chat behind an inbox card, for the split view. */
export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return route("viewer", () => {
    const { db, z } = services();
    return chatThread(db, z, id);
  });
}
