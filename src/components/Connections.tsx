"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { useConfirm } from "./Confirm";
import { translator, type Lang } from "@/lib/i18n";
import type { Line } from "@/lib/page";

type Keys = { ig_app_id: boolean; ig_app_secret: boolean; x_client_id: boolean; x_client_secret: boolean; zernio_api_key: boolean };
const LABEL = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" } as const;
const STATE_KEY = { on: "st_on_time", stopped: "st_stopped", off: "st_off", hand: "st_hand" } as const;
const CHIP = { on: "published", stopped: "failed", off: "", hand: "manual" } as const;

export function Connections({ lang, isAdmin, lines, keys, redirects, bundleSet = false, igLikes = true }: { lang: Lang; isAdmin: boolean; lines: Line[]; keys: Keys; redirects: { instagram: string | null; x: string | null }; bundleSet?: boolean;
  /** false: Instagram is linked with Instagram login (no comment likes); offer the Facebook link. */ igLikes?: boolean }) {
  const t = translator(lang);
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [zkey, setZkey] = useState("");
  const [bkey, setBkey] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [ask, dialog] = useConfirm();

  async function send(url: string, method: string, body?: unknown, ok?: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? t("err_generic"));
      setMsg({ kind: "ok", text: ok ?? t("saved") }); router.refresh(); return j;
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); } finally { setBusy(false); }
  }

  const action = (l: Line) => {
    if (!isAdmin) return null;
    // Snapchat goes through bundle.social: key first (card below), then Snapchat's own login.
    if (l.platform === "snapchat")
      return bundleSet ? <a className={`btn sm${l.state === "on" ? "" : " primary"}`} href="/api/connect/bundle/snapchat"><Icon name="link" size="sm" />{l.state === "on" ? t("reconnect") : t("connect")}</a>
        : <a className="btn sm quiet" href="#bundle-key"><Icon name="key" size="sm" />{L("أضف مفتاح bundle.social", "Add the bundle.social key")}</a>;
    // Instagram goes through Zernio unless a Meta app is set up (Advanced); X needs its own app.
    if (l.platform === "x" || (l.platform === "instagram" && keys.ig_app_id))
      return <a className={`btn sm${l.state === "on" ? "" : " primary"}`} href={`/api/connect/${l.platform}`}><Icon name="link" size="sm" />{l.state === "off" ? t("connect") : t("reconnect")}</a>;
    const zernio = <button className={`btn sm${l.state === "on" ? "" : " primary"}`} disabled={busy} onClick={() => send("/api/connect/zernio", "POST", {}, t("saved"))}><Icon name="refresh" size="sm" />{l.state === "on" ? t("reconnect") : t("connect")}</button>;
    // Instagram linked with Instagram login can't like comments; the Facebook-Page link can (owner, 2026-12-05).
    if (l.platform === "instagram" && l.state === "on" && keys.zernio_api_key && !igLikes)
      return <>{zernio}<a className="btn sm primary" href="/api/connect/instagram-facebook" title={L("يفعّل الإعجاب بالتعليقات", "Turns on liking comments")}><Icon name="heart" size="sm" />{L("اربط عبر فيسبوك", "Link through Facebook")}</a></>;
    return zernio;
  };

  return (
    <>
      {dialog}
      <section className="panel">
        <h2>{t("connections")}</h2>
        <div className="rows">
          {lines.map((l) => (
            <div key={l.platform} className="row">
              <div className="r-main"><span className="plat"><Icon name={l.platform} /></span>
                <div><b>{LABEL[l.platform]}</b>
                  <p className="muted" style={{ fontSize: ".85rem" }}>{l.handle ? t("connected_as", { handle: l.handle }) : l.platform === "snapchat" ? L("يُنشر يدويًا من الجوال حتى تربطه عبر bundle.social.", "Posted by hand from the phone until you connect it through bundle.social.") : (l.platform === "tiktok" || l.platform === "instagram") ? "Zernio" : l.platform === "x" ? t("x_paused") : ""}</p></div>
              </div>
              <div className="r-act">
                <span className={`chip ${CHIP[l.state]}`}><span className="dot" />{t(STATE_KEY[l.state])}</span>
                {action(l)}
                {isAdmin && l.state !== "off" && l.state !== "hand" && <button className="btn sm quiet danger" disabled={busy} onClick={async () => { if (await ask({ title: `${t("disconnect")} ${LABEL[l.platform]}?`, body: L("يتوقف النشر والرسائل على هذا الحساب حتى تربطه من جديد.", "Posting and messages stop on this account until you connect it again."), ok: t("disconnect"), cancel: t("cancel"), danger: true })) send(`/api/connections?platform=${l.platform}`, "DELETE"); }}>{t("disconnect")}</button>}
              </div>
            </div>
          ))}
        </div>
        {msg && <p className={`alert ${msg.kind}`} role="status" style={{ marginTop: 12 }}>{msg.text}</p>}
      </section>

      {isAdmin ? (
        <>
          <section className="panel stack">
            <div><h2>{t("zernio_key")}</h2><p className="muted" style={{ fontSize: ".9rem" }}>{keys.zernio_api_key ? `${t("is_set")} ✓` : t("not_set")} · Instagram{lang === "ar" ? "، " : ", "}TikTok</p></div>
            <div className="actions-bar">
              <input className="input" style={{ flex: 1, minWidth: 220 }} type="password" placeholder="sk_…" value={zkey} onChange={(e) => setZkey(e.target.value)} autoComplete="off" dir="ltr" />
              <button className="btn dark" disabled={busy} onClick={async () => { if (await send("/api/connect/zernio", "POST", zkey ? { apiKey: zkey } : {})) setZkey(""); }}>{t("zernio_check")}</button>
            </div>
          </section>
          <section className="panel stack" id="bundle-key">
            <div><h2>{L("مفتاح bundle.social", "bundle.social key")}</h2>
              <p className="muted" style={{ fontSize: ".9rem" }}>{bundleSet ? `${t("is_set")} ✓` : t("not_set")} · Snapchat ({L("قصص وسبوتلايت", "Stories and Spotlight")})</p></div>
            {!bundleSet && (
              <ol className="steps small">
                <li>{L("أنشئ حسابًا في bundle.social بإيميل الشركة (الخطة المجانية: ٢٠ منشورًا في الشهر).", "Create a bundle.social account with the company email (free plan: 20 posts a month).")}</li>
                <li>{L("من Settings ← API Keys أنشئ مفتاحًا والصقه هنا.", "In Settings → API Keys, create a key and paste it here.")}</li>
                <li>{L("اضغط «ربط» في صف سناب شات وسجّل دخول سناب (يلزم حساب عام Public Profile).", "Press Connect on the Snapchat row and sign in to Snapchat (a Public Profile is required).")}</li>
              </ol>
            )}
            <div className="actions-bar">
              <input className="input" style={{ flex: 1, minWidth: 220 }} type="password" placeholder={bundleSet ? "••••••" : "API key"} value={bkey} onChange={(e) => setBkey(e.target.value)} autoComplete="off" dir="ltr" />
              <button className="btn dark" disabled={busy || (!bkey && !bundleSet)} onClick={async () => {
                const j = await send("/api/connect/bundle", "POST", bkey ? { apiKey: bkey } : {}, L("تم حفظ المفتاح. الآن اضغط «ربط» في صف سناب شات.", "Key saved. Now press Connect on the Snapchat row."));
                if (j) { setBkey(""); if (j.snapchat) setMsg({ kind: "ok", text: t("connected_as", { handle: j.snapchat }) }); }
              }}>{t("zernio_check")}</button>
            </div>
          </section>
          <details className="panel stack">
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>{t("advanced")}</summary>
            <div><h2>{t("app_keys")}</h2><p className="muted" style={{ fontSize: ".9rem" }}>{t("keys_note")}</p></div>
            <div className="grid2">
              {(["ig_app_id", "ig_app_secret", "x_client_id", "x_client_secret"] as const).map((k) => (
                <label key={k} className="field"><span>{t(k)} <span className="muted">· {keys[k] ? t("is_set") : t("not_set")}</span></span>
                  <input className="input" dir="ltr" type={k.endsWith("secret") ? "password" : "text"} autoComplete="off" value={vals[k] ?? ""} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} placeholder={keys[k] ? "••••••" : ""} />
                </label>
              ))}
            </div>
            <div className="actions-bar"><button className="btn dark" disabled={busy || !Object.values(vals).some(Boolean)} onClick={async () => {
              const body = Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim()));
              if (await send("/api/settings/keys", "POST", body)) setVals({});
            }}><Icon name="key" size="sm" />{t("save_keys")}</button></div>
            <div className="field"><span>{t("redirect_uris")}</span>
              {redirects.instagram && <div className="copybox"><code>{redirects.instagram}</code></div>}
              {redirects.x && <div className="copybox"><code>{redirects.x}</code></div>}
            </div>
          </details>
        </>
      ) : <p className="alert wait">{t("viewer_note")}</p>}
    </>
  );
}
