"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import type { Lang } from "@/lib/i18n";
import type { WaAccount, WaSettings } from "@/lib/whatsapp";

/** Settings → WhatsApp customer service: connect (via Zernio), bot on/off, holding message. */
export function WhatsAppCard({ lang, isAdmin, account, settings, zernio, waiting }: { lang: Lang; isAdmin: boolean; account: WaAccount | null; settings: WaSettings; zernio: boolean; waiting: number }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [handoff, setHandoff] = useState(settings.handoff);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);

  async function send(body: unknown, ok: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/whatsapp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? L("حدث خطأ، حاول مرة أخرى", "Something went wrong, try again"));
      setMsg(j.warning ? { kind: "bad", text: j.warning } : { kind: "ok", text: ok });
      router.refresh();
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); } finally { setBusy(false); }
  }

  return (
    <section className="panel stack wa-card">
      <div className="row-head">
        <span className="plat"><Icon name="whatsapp" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2>{L("واتساب · خدمة العملاء", "WhatsApp · customer service")}</h2>
          <p className="muted small">{account
            ? <><bdi dir="ltr">{account.phone ?? account.name ?? "WhatsApp"}</bdi>{account.name && account.phone ? ` · ${account.name}` : ""}</>
            : L("غير متصل", "Not connected")}</p>
        </div>
        {account && <span className={`chip ${settings.bot ? "published" : "manual"}`}><span className="dot" />{settings.bot ? L("البوت يعمل", "Bot on") : L("ردود يدوية", "Manual replies")}</span>}
      </div>

      {!account ? (
        <>
          <ol className="steps small">
            <li>{L("في Zernio (بحساب الشركة): أضف حساب WhatsApp وسجّل دخول Meta، واختر رقم الشركة.", "In Zernio (company account): add a WhatsApp account, sign in with Meta, pick the company number.")}</li>
            <li>{L("رقم مستخدم في تطبيق WhatsApp Business؟ اختر الربط مع التطبيق (Coexistence) لتبقى المحادثات في جوالك أيضًا.", "Number already in the WhatsApp Business app? Choose the app option (coexistence) so chats stay on the phone too.")}</li>
            <li>{L("ارجع هنا واضغط «تحقق».", "Come back here and press Check.")}</li>
          </ol>
          <p className="muted small">{L("الحساب الثالث في Zernio بـ 6$ شهريًا. أول 1000 رد شهريًا مجاني من Meta.", "A third Zernio account is $6/month. Meta's first 1,000 replies a month are free.")}</p>
          {isAdmin && <div className="actions-bar"><button className="btn dark" disabled={busy || !zernio} onClick={() => send({ action: "check" }, L("تم ✓", "Done ✓"))}><Icon name="refresh" size="sm" />{L("تحقق", "Check")}</button></div>}
          {!zernio && <small className="muted">{L("أضف مفتاح Zernio أولًا.", "Add the Zernio key first.")}</small>}
        </>
      ) : (
        <>
          <label className="check big">
            <input type="checkbox" checked={settings.bot} disabled={!isAdmin || busy} onChange={(e) => send({ action: "settings", bot: e.target.checked }, e.target.checked ? L("البوت يعمل الآن", "Bot is on") : L("البوت متوقف", "Bot is off"))} />
            <span><b>{L("رد آلي بالذكاء الاصطناعي", "AI auto-replies")}</b><br />
              <small className="muted">{L("يرد على الأسئلة البسيطة فورًا (كيف يعمل التطبيق، المقاهي، الروابط). الشكاوى والدفع والشراكات وأي شيء غير واضح تتحول لكم مع رسالة انتظار وتنبيه.", "Answers simple questions at once (how it works, cafés, links). Complaints, payments, partnerships and anything unclear come to you, with a holding message and an alert.")}</small></span>
          </label>
          <label className="field"><span>{L("رسالة الانتظار عند التحويل للفريق", "Holding message when a chat goes to the team")}</span>
            <textarea className="textarea" dir="auto" style={{ minHeight: 70 }} value={handoff} disabled={!isAdmin} onChange={(e) => setHandoff(e.target.value)} />
          </label>
          <ul className="facts small muted">
            <li>{L("عندما يرد أحد من الفريق، يتوقف البوت في تلك المحادثة حتى تضغط «أرجعها للبوت» أو تمر 24 ساعة.", "When a teammate replies, the bot stays quiet in that chat until you press “Hand back to bot” or 24 hours pass.")}</li>
            <li>{settings.hookOn ? L("الردود الفورية مفعّلة.", "Instant replies are on.") : L("الردود تصل خلال دقيقتين. اضغط «تحقق» لتفعيل الردود الفورية.", "Replies go out within 2 minutes. Press Check to switch on instant replies.")}</li>
            <li>{L("يعمل البوت ما دام جهاز الشركة يعمل.", "The bot works while the company PC is on.")}</li>
          </ul>
          <div className="actions-bar">
            {isAdmin && <button className="btn dark" disabled={busy || handoff.trim() === settings.handoff} onClick={() => send({ action: "settings", handoff }, L("تم الحفظ", "Saved"))}>{L("حفظ", "Save")}</button>}
            <a className="btn quiet" href="/inbox?net=whatsapp"><Icon name="inbox" size="sm" />{L("المحادثات", "Chats")}{waiting > 0 && <span className="badge num">{waiting}</span>}</a>
            {isAdmin && <button className="btn quiet" disabled={busy} onClick={() => send({ action: "check" }, L("تم ✓", "Done ✓"))}><Icon name="refresh" size="sm" />{L("تحقق", "Check")}</button>}
          </div>
        </>
      )}
      {msg && <p className={`alert ${msg.kind}`} role="status">{msg.text}</p>}
    </section>
  );
}
