import { runtime } from "@/lib/runtime";
import { readMedia } from "@/lib/media";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { db, cfg } = runtime();
  const clean = id.replace(/\.[a-z0-9]+$/, "");
  const m = /^[A-Za-z0-9_-]{24}$/.test(clean) ? readMedia(db, clean, cfg.dataDir) : null;
  if (!m) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(m.bytes), { headers: { "content-type": m.mime, "cache-control": "public, max-age=31536000, immutable" } });
}
