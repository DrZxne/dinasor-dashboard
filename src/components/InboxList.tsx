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
  const [imgOk, setImgOk] = useState(true);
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
    : it.status === "failed" ? ["failed", t("failed_label")] : done ? ["published", it.status === "dismissed" ? t("dismiss") : t("sent_label")] : null;
  const when = fmt(lang, it.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  return (
    <article className="msg">
      {it.kind === "comment" ? (
        <a className="msg-post" href={it.permalink ?? "#"} target="_blank" rel="noreferrer" title={t("open_app")}>
          <span className="pthumb">{it.postPicture && imgOk ? <img src={it.postPicture} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} /> : <Icon name={it.platform} />}</span>
          <span style={{ minWidth: 0 }}>
            <span className="pcap" dir="auto">{it.postCaption || "—"}</span>
            <small><Icon name={it.platform} size="sm" />{PL[it.platform]} · {t("comment_on")}</small>
          </span>
          <Icon name="chevron" size="sm" className="flip" />
        </a>
      ) : (
        <a className="msg-post" href={it.permalink ?? "#"} target="_blank" rel="noreferrer">
          <span className="pthumb" style={{ height: 60, borderRadius: "50%" }}><Icon name="send" /></span>
          <span><b>{t("dm_label")}</b><small><Icon name={it.platform} size="sm" />{PL[it.platform]}</small></span>
          <Icon name="chevron" size="sm" className="flip" />
        </a>
      )}
      <div className="msg-body">
        <div className="who">
          <span className="avatar">{[...(it.authorName ?? it.author ?? "·")][0]}</span>
          <span><b>{it.authorName ?? it.author ?? "—"}</b>{it.author && <span className="muted" dir="ltr"> @{it.author}</span>} <span className="muted num">· {when}</span></span>
          {state && <span className={`chip ${state[0]}`}><span className="dot" />{state[1]}</span>}
        </div>
        <p className="bubble" dir="auto">{it.text}</p>
        {done && it.reply && <p className="bubble me" dir="auto">{it.reply}</p>}
        {canEdit && !done && (
          <>
            {it.reason && it.status === "needs_owner" && <p className="why">{it.reason}</p>}
            <div className="reply-box">
              <textarea value={text} onChange={(e) => setText(e.target.value)} dir="auto" placeholder={lang === "ar" ? "اكتب ردك…" : "Write a reply…"} />
              {err && <p className="alert bad" role="alert">{err}</p>}
              <div className="actions-bar">
                <button className="btn quiet sm" disabled={busy} onClick={() => act("dismiss")}>{t("dismiss")}</button>
                <button className="btn primary sm" disabled={busy || !text.trim()} onClick={() => act("send")}><Icon name="send" size="sm" className="flip" />{t("send")}</button>
              </div>
            </div>
          </>
        )}
      </div>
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
    <div className="inbox">
      {canEdit && <div className="actions-bar"><button className="btn" onClick={refresh} disabled={busy}><Icon name="refresh" size="sm" />{busy ? "…" : t("refresh")}</button>{msg && <span className="muted num">{msg}</span>}</div>}
      {items.length === 0 && <div className="clear"><img src="/brand/04-sleepy.png" alt="" /><div><h2>{t("inbox_empty")}</h2></div></div>}
      {items.map((it) => <Item key={it.id} it={it} lang={lang} canEdit={canEdit} />)}
    </div>
  );
}
