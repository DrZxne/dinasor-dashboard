import { NextResponse } from "next/server";
import { services } from "@/lib/services";
import { checkHookSecret } from "@/lib/whatsapp";
import { syncWhatsApp } from "@/lib/inbox";
import { notifyAll } from "@/lib/notify";

/**
 * Public (Tailscale Funnel) webhook from Zernio. The random path segment is the secret.
 * A new WhatsApp message triggers an immediate WhatsApp sync; the reply is drafted and, in bot mode, sent.
 * We answer Zernio at once and do the work after, so slow AI calls never time the webhook out.
 */
export async function POST(req: Request, { params }: { params: Promise<{ secret: string }> }) {
  const { secret } = await params;
  const { db, z, ai } = services();
  if (!checkHookSecret(db, secret)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const ev = (await req.json().catch(() => ({}))) as { event?: string; message?: { platform?: string }; account?: { platform?: string } };
  const isWa = ev.message?.platform === "whatsapp" || ev.account?.platform === "whatsapp";
  if (ev.event === "message.received" && isWa && z) {
    void (async () => {
      try {
        const r = await syncWhatsApp(db, z, ai);
        if (r.handoffs) await notifyAll(db, { title: "ديناصور · واتساب", body: "عميل يحتاج أحد من الفريق", url: "/inbox?net=whatsapp&who=all", tag: "whatsapp" });
        else if (r.added && !r.autoSent) await notifyAll(db, { title: "ديناصور · واتساب", body: `${r.added} رسالة جديدة`, url: "/inbox?net=whatsapp", tag: "whatsapp" });
        if (r.errors.length) console.error("[hooks/zernio]", r.errors.join("; "));
      } catch (e) { console.error("[hooks/zernio]", e); }
    })();
  }
  return NextResponse.json({ ok: true });
}

export async function GET() { return NextResponse.json({ ok: true }); }
