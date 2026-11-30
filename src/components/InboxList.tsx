"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { translator, fmt, type Lang } from "@/lib/i18n";
import type { InboxItem } from "@/lib/inbox";

const PL: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", x: "X", snapchat: "Snapchat" };

function Item({ it, lang, canEdit }: { it: InboxItem; lang: Lang; canEdit: boolean }) {
  const t = translator(lang);
  const router = useRouter();
  const [text, setText] = useState(it.reply ?? it.draft ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const done = it.status === "sent" || it.status === "auto_sent" || it.status === "dismissed";
  async function act(action: "send" | "dismiss") {
    setBusy(true); setErr("");
    const r = await fetch(`/api/inbox/${encodeURIComponent(it.id)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, text }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(j.message ?? t("err_generic")); return; }
    router.refresh();
  }
  const state = it.status === "needs_owner" ? ["failed", t("wait_owner")] : it.status === "drafted" ? ["pending", t("drafted_ai")]
    : it.status === "failed" ? ["failed", t("failed_label")] : done ? ["published", it.status === "dismissed" ? t("dismiss") : t("sent_label")] : ["", "…"];
  return (
    <article className="panel stack" style={{ gap: 10 }}>
      <div className="row" style={{ padding: 0 }}>
        <div className="r-main">
          <span className="plat"><Icon name={it.platform} /></span>
          <div style={{ minWidth: 0 }}>
            <b>{it.authorName ?? it.author ?? "—"}</b>{it.author && <span className="muted" dir="ltr"> @{it.author}</span>}
            <p className="muted" style={{ fontSize: ".82rem" }}>{it.kind === "dm" ? t("dm_label") : `${t("comment_on")} «${(it.postCaption ?? "").slice(0, 50)}»`} · <span className="num">{fmt(lang, it.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })}</span></p>
          </div>
        </div>
        <span className={`chip ${state[0]}`}><span className="dot" />{state[1]}</span>
      </div>
      <p style={{ fontSize: "1.02rem" }} dir="auto">{it.text}</p>
      {it.reason && it.status === "needs_owner" && <p className="muted" style={{ fontSize: ".82rem" }}>{it.reason}</p>}
      {canEdit && !done ? (
        <>
          <textarea className="textarea" style={{ minHeight: 80 }} value={text} onChange={(e) => setText(e.target.value)} dir="auto" placeholder="…" />
          {err && <p className="alert bad" role="alert">{err}</p>}
          <div className="actions-bar">
            <button className="btn primary" disabled={busy || !text.trim()} onClick={() => act("send")}><Icon name="send" size="sm" className="flip" />{t("send")}</button>
            <button className="btn quiet" disabled={busy} onClick={() => act("dismiss")}>{t("dismiss")}</button>
            {it.permalink && <a className="btn quiet" href={it.permalink} target="_blank" rel="noreferrer">{t("open_app")}</a>}
          </div>
        </>
      ) : (it.reply && <p className="alert ok" dir="auto">{it.reply}</p>)}
    </article>
  );
}

export function InboxList({ items, lang, canEdit }: { items: InboxItem[]; lang: Lang; canEdit: boolean }) {
  const t = translator(lang);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function refresh() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/inbox/sync", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? `+${j.added ?? 0}` : j.message ?? t("err_generic"));
    router.refresh();
  }
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      {canEdit && <div className="actions-bar"><button className="btn" onClick={refresh} disabled={busy}><Icon name="refresh" size="sm" />{t("refresh")}</button>{msg && <span className="muted num">{msg}</span>}</div>}
      {items.length === 0 && <div className="clear"><img src="/brand/04-sleepy.png" alt="" /><div><h2>{t("inbox_empty")}</h2></div></div>}
      {items.map((it) => <Item key={it.id} it={it} lang={lang} canEdit={canEdit} />)}
    </div>
  );
}
