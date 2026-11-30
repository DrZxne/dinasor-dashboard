"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { translator, type Lang } from "@/lib/i18n";
import type { Line } from "@/lib/page";

type Keys = { ig_app_id: boolean; ig_app_secret: boolean; x_client_id: boolean; x_client_secret: boolean; zernio_api_key: boolean };
const LABEL = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" } as const;
const STATE_KEY = { on: "st_on_time", stopped: "st_stopped", off: "st_off", hand: "st_hand" } as const;
const CHIP = { on: "published", stopped: "failed", off: "", hand: "manual" } as const;

export function Connections({ lang, isAdmin, lines, keys, redirects }: { lang: Lang; isAdmin: boolean; lines: Line[]; keys: Keys; redirects: { instagram: string | null; x: string | null } }) {
  const t = translator(lang);
  const router = useRouter();
  const [zkey, setZkey] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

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
    // Instagram goes through Zernio unless a Meta app is set up (Advanced); X needs its own app.
    if (l.platform === "x" || (l.platform === "instagram" && keys.ig_app_id))
      return <a className={`btn sm${l.state === "on" ? "" : " primary"}`} href={`/api/connect/${l.platform}`}><Icon name="link" size="sm" />{l.state === "off" ? t("connect") : t("reconnect")}</a>;
    return <button className={`btn sm${l.state === "on" ? "" : " primary"}`} disabled={busy} onClick={() => send("/api/connect/zernio", "POST", {}, t("saved"))}><Icon name="refresh" size="sm" />{l.state === "on" ? t("reconnect") : t("connect")}</button>;
  };

  return (
    <>
      <section className="panel">
        <h2>{t("connections")}</h2>
        <div className="rows">
          {lines.map((l) => (
            <div key={l.platform} className="row">
              <div className="r-main"><span className="plat"><Icon name={l.platform} /></span>
                <div><b>{LABEL[l.platform]}</b>
                  <p className="muted" style={{ fontSize: ".85rem" }}>{l.handle ? t("connected_as", { handle: l.handle }) : l.platform === "snapchat" ? t("snap_manual_note") : (l.platform === "tiktok" || l.platform === "instagram") ? "Zernio" : l.platform === "x" ? t("x_paused") : ""}</p></div>
              </div>
              <div className="r-act">
                <span className={`chip ${CHIP[l.state]}`}><span className="dot" />{t(STATE_KEY[l.state])}</span>
                {l.platform !== "snapchat" && action(l)}
                {isAdmin && l.state !== "off" && l.state !== "hand" && <button className="btn sm quiet danger" disabled={busy} onClick={() => confirm(`${t("disconnect")} ${LABEL[l.platform]}?`) && send(`/api/connections?platform=${l.platform}`, "DELETE")}>{t("disconnect")}</button>}
              </div>
            </div>
          ))}
        </div>
        {msg && <p className={`alert ${msg.kind}`} role="status" style={{ marginTop: 12 }}>{msg.text}</p>}
      </section>

      {isAdmin ? (
        <>
          <section className="panel stack">
            <div><h2>{t("zernio_key")}</h2><p className="muted" style={{ fontSize: ".9rem" }}>{keys.zernio_api_key ? `${t("is_set")} ✓` : t("not_set")} · TikTok{lang === "ar" ? "، " : ", "}Snapchat</p></div>
            <div className="actions-bar">
              <input className="input" style={{ flex: 1, minWidth: 220 }} type="password" placeholder="sk_…" value={zkey} onChange={(e) => setZkey(e.target.value)} autoComplete="off" dir="ltr" />
              <button className="btn dark" disabled={busy} onClick={async () => { if (await send("/api/connect/zernio", "POST", zkey ? { apiKey: zkey } : {})) setZkey(""); }}>{t("zernio_check")}</button>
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
