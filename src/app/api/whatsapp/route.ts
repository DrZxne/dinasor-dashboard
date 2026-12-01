import { NextResponse } from "next/server";
import { route, body } from "@/lib/api";
import { services } from "@/lib/services";
import { getSetting, setSetting } from "@/lib/repo";
import { logActivity } from "@/lib/activity";
import { requireRole } from "@/lib/users";
import { getWaAccount, setWaAccount, pickWhatsApp, waSettings, saveWaSettings, takeOver, handBack, hookSecret, chatMode } from "@/lib/whatsapp";

function status() {
  const { db } = services();
  return { account: getWaAccount(db), settings: waSettings(db), zernio: !!getSetting(db, "zernio_api_key") };
}

export async function GET() { return route("viewer", () => status()); }

/**
 * { action: "check" }  find the WhatsApp number in Zernio and turn on instant replies (webhook)
 * { action: "settings", bot?, handoff? }
 * { action: "takeover" | "handback", conversationId }
 */
export async function POST(req: Request) {
  const b = await body<{ action?: string; bot?: boolean; handoff?: string; conversationId?: string }>(req);
  return route("editor", async (u) => {
    const { db, cfg, z } = services();
    if (b.action === "check") {
      requireRole(u, "admin");
      if (!z) return NextResponse.json({ error: "no_zernio", message: "Add the Zernio key first (Settings → Connections)" }, { status: 400 });
      const wa = pickWhatsApp(await z.accounts());
      setWaAccount(db, wa);
      logActivity(db, u.id, "whatsapp.check", null, { found: !!wa });
      if (wa && !getSetting(db, "wa_hook_id")) {
        try {
          const r = await z.createWebhook({ name: "Dinasor dashboard", url: `${cfg.publicBaseUrl}/hooks/zernio/${hookSecret(db)}`, events: ["message.received"], accountIds: [wa.accountId] });
          setSetting(db, "wa_hook_id", r._id ?? r.id ?? r.webhook?._id ?? r.webhook?.id ?? "on");
        } catch (e) { return { ...status(), warning: `Connected, but instant replies couldn't be switched on (${(e as Error).message}). Replies still go out within 2 minutes.` }; }
      }
      return status();
    }
    if (b.action === "settings") { saveWaSettings(db, { bot: b.bot, handoff: b.handoff }, u); return status(); }
    if (b.action === "takeover" || b.action === "handback") {
      const id = String(b.conversationId ?? "");
      if (!id || !db.prepare("SELECT 1 FROM inbox WHERE conversation_id=? AND platform='whatsapp' LIMIT 1").get(id)) throw new Error("Chat not found");
      if (b.action === "takeover") takeOver(db, id, u, "manual"); else handBack(db, id, u);
      return { mode: chatMode(db, id) };
    }
    throw new Error("Unknown action");
  });
}
