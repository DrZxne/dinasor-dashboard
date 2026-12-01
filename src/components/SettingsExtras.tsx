"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { translator, type Lang } from "@/lib/i18n";

type Props = { lang: Lang; isAdmin: boolean; aiSet: boolean; slackSet: boolean; infoSheet: string; autoSend: boolean; backupDir: string };

const b64ToU8 = (s: string) => { const b = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

/** Notifications for this device (everyone), plus AI key, Slack, info sheet, auto-send and backups (admins). */
export function SettingsExtras(p: Props) {
  const t = translator(p.lang);
  const router = useRouter();
  const [ai, setAi] = useState(""); const [slack, setSlack] = useState(""); const [sheet, setSheet] = useState(p.infoSheet);
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState<"unknown" | "on" | "off" | "unsupported">("unknown");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) { setPush("unsupported"); return; }
    navigator.serviceWorker.getRegistration("/").then(async (r) => setPush((await r?.pushManager.getSubscription()) ? "on" : "off"));
  }, []);

  async function post(url: string, body: unknown, ok = t("saved")) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? t("err_generic"));
      setMsg({ kind: "ok", text: ok }); router.refresh(); return j;
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); return null; } finally { setBusy(false); }
  }
  async function enablePush() {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error(t("push_ios"));
      const { publicKey } = await (await fetch("/api/push")).json();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(publicKey) });
      await post("/api/push", { subscription: sub.toJSON(), test: true }, t("push_on"));
      setPush("on");
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); }
  }

  return (
    <>
      <section className="panel stack">
        <h2>{t("notifications")}</h2>
        {push === "on" ? <div className="actions-bar"><span className="chip published"><span className="dot" />{t("push_on")}</span><button className="btn sm" onClick={() => post("/api/push", { test: true })}>{t("push_test")}</button></div>
          : push === "unsupported" ? <p className="muted">{t("push_ios")}</p>
          : <div className="stack"><button className="btn primary" onClick={enablePush}><Icon name="alert" size="sm" />{t("enable_push")}</button><small className="muted">{t("push_ios")}</small></div>}
      </section>
      {p.isAdmin && (
        <>
          <section className="panel stack">
            <h2>{t("ai_key")}</h2>
            <p className="muted" style={{ fontSize: ".85rem" }}>{p.aiSet ? `${t("is_set")} ✓` : t("not_set")}</p>
            <div className="actions-bar">
              <input className="input" style={{ flex: 1, minWidth: 200 }} type="password" dir="ltr" placeholder="sk-ant-…" value={ai} onChange={(e) => setAi(e.target.value)} autoComplete="off" />
              <button className="btn dark" disabled={busy || !ai.trim()} onClick={async () => { if (await post("/api/settings/keys", { anthropic_api_key: ai })) setAi(""); }}>{t("save")}</button>
            </div>
          </section>
          <section className="panel stack">
            <h2>{t("slack")}</h2>
            <p className="muted" style={{ fontSize: ".85rem" }}>{t("slack_note")} {p.slackSet ? `· ${t("is_set")} ✓` : ""}</p>
            <div className="actions-bar">
              <input className="input" style={{ flex: 1, minWidth: 200 }} dir="ltr" placeholder={t("slack_ph")} value={slack} onChange={(e) => setSlack(e.target.value)} autoComplete="off" />
              <button className="btn dark" disabled={busy || !slack.trim()} onClick={async () => { if (await post("/api/settings/extra", { slack_webhook: slack })) setSlack(""); }}>{t("save")}</button>
            </div>
          </section>
          <section className="panel stack">
            <h2>{t("info_sheet")}</h2>
            <p className="muted" style={{ fontSize: ".85rem" }}>{t("info_sheet_note")}</p>
            <textarea className="textarea" value={sheet} onChange={(e) => setSheet(e.target.value)} dir="auto" />
            <div className="actions-bar"><button className="btn dark" disabled={busy || sheet === p.infoSheet} onClick={() => post("/api/settings/extra", { info_sheet: sheet })}>{t("save")}</button></div>
          </section>
          <section className="panel stack">
            <h2>{t("auto_send")}</h2>
            <p className="muted" style={{ fontSize: ".85rem" }}>{t("auto_send_note")}</p>
            <div className="seg" style={{ background: "var(--chip)", width: "max-content" }}>
              {(["off", "on"] as const).map((v) => <button key={v} type="button" style={{ color: "var(--fg)" }} aria-pressed={(v === "on") === p.autoSend} onClick={() => post("/api/settings/extra", { auto_send: v })}>{t(v)}</button>)}
            </div>
          </section>
          <section className="panel stack">
            <h2>{t("backups")}</h2>
            <p className="muted" style={{ fontSize: ".85rem" }}>{t("backup_note")} <span dir="ltr" style={{ overflowWrap: "anywhere" }}>{p.backupDir}</span></p>
            <div className="actions-bar"><button className="btn" disabled={busy} onClick={() => post("/api/backup", {})}>{t("backup_now")}</button></div>
          </section>
        </>
      )}
      {msg && <p className={`alert ${msg.kind}`} role="status">{msg.text}</p>}
    </>
  );
}
