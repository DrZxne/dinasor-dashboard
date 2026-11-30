import { NextResponse } from "next/server";
import { requireUser, errorResponse } from "@/lib/current";
import { services } from "@/lib/services";
import { sendReply, dismissItem } from "@/lib/inbox";

/** { action: "send", text } or { action: "dismiss" } */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as { action?: string; text?: string };
  const { db, z } = services();
  try {
    if (b.action === "dismiss") { dismissItem(db, id, u); return NextResponse.json({ ok: true }); }
    if (!z) return NextResponse.json({ error: "no_zernio", message: "Connect Zernio in Settings first" }, { status: 400 });
    return NextResponse.json({ item: await sendReply(db, z, id, String(b.text ?? ""), u) });
  } catch (e) {
    try { return errorResponse(e); } catch { return NextResponse.json({ error: "send_failed", message: (e as Error).message }, { status: 400 }); }
  }
}
