"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { translator, fmt, type Lang } from "@/lib/i18n";
import type { Row, SavedReply } from "@/lib/engage";
import type { ChatMode } from "@/lib/whatsapp";

const PL: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", x: "X", snapchat: "Snapchat", whatsapp: "WhatsApp" };
type Person = { id: string; name: string };
/** Stable colour slot (0-3) for a person's initial. */
const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 4;
const OPEN = new Set(["new", "drafted", "needs_owner", "failed"]);
/** AI categories in the team's language (the AI's own reason is English). */
const CAT: Record<string, [string, string]> = {
  billing: ["دفع واشتراك", "Billing"], complaint: ["شكوى", "Complaint"], partnership: ["شراكة", "Partnership"], press: ["صحافة", "Press"],
  negative: ["رسالة سلبية", "Negative"], spam: ["مزعج", "Spam"], other: ["غير واضح", "Unclear"], question: ["سؤال", "Question"],
  praise: ["مدح", "Praise"], quiz_answer: ["إجابة مسابقة", "Quiz answer"], how_it_works: ["طريقة الاستخدام", "How it works"], cafes: ["المقاهي", "Cafés"], link: ["رابط", "Link"],
};

async function post(url: string, data: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message ?? "Something went wrong, try again");
  return j;
}

function Item({ it, lang, canEdit, users, saved, replyingName, selected, onSelect, me, mode, waBot }: {
  it: Row; lang: Lang; canEdit: boolean; users: Person[]; saved: SavedReply[]; replyingName?: string; selected: boolean; onSelect: (v: boolean) => void; me: string; mode?: ChatMode; waBot?: boolean;
}) {
  const t = translator(lang);
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [text, setText] = useState(it.reply ?? it.draft ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [imgOk, setImgOk] = useState(true);
  const [other, setOther] = useState<string | null>(replyingName ?? null);
  const [history, setHistory] = useState<Row[] | null>(null);
  const [tagging, setTagging] = useState(false);
  const [tagText, setTagText] = useState("");
  const beat = useRef<ReturnType<typeof setInterval> | null>(null);
  const open = OPEN.has(it.status);

  async function run(fn: () => Promise<unknown>, refresh = true) {
    setBusy(true); setErr("");
    try { await fn(); if (refresh) router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const act = (action: string, extra: Record<string, unknown> = {}) => post(`/api/inbox/${encodeURIComponent(it.id)}`, { action, ...extra });

  // Collision detection: heartbeat while the reply box has focus; show who else is answering.
  function startTyping() {
    if (beat.current || !canEdit) return;
    const ping = () => act("replying").then((j) => setOther(j.other?.name ?? null)).catch(() => {});
    ping(); beat.current = setInterval(ping, 30_000);
  }
  useEffect(() => () => { if (beat.current) { clearInterval(beat.current); act("stop_replying").catch(() => {}); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleHistory() {
    if (history) { setHistory(null); return; }
    const r = await fetch(`/api/inbox/${encodeURIComponent(it.id)}`); const j = await r.json().catch(() => ({}));
    setHistory(j.history ?? []);
  }
  const addTag = () => { const v = tagText.trim(); if (!v) { setTagging(false); return; } setTagText(""); setTagging(false); run(() => act("tags", { tags: [...it.tags, v] })); };

  const state = it.status === "needs_owner" ? ["failed", t("wait_owner")] : it.status === "drafted" ? ["pending", t("drafted_ai")]
    : it.status === "failed" ? ["failed", t("failed_label")] : it.status === "dismissed" ? ["published", L("مكتملة", "Completed")]
    : it.status === "sent" || it.status === "auto_sent" ? ["published", it.status === "auto_sent" ? L("رد آلي", "Auto-replied") : t("sent_label")] : null;
  const when = fmt(lang, it.createdAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  const assignee = users.find((u) => u.id === it.assignee);

  return (
    <article className={`msg${selected ? " sel" : ""}`}>
      <div className="msg-top">
        {canEdit && open && <input type="checkbox" className="pick-box" checked={selected} onChange={(e) => onSelect(e.target.checked)} aria-label={L("تحديد", "Select")} />}
        <a className="msg-post" href={it.permalink ?? "#"} target="_blank" rel="noreferrer" title={t("open_app")}>
          {it.kind === "comment" ? (
            <>
              <span className="pthumb">{it.postPicture && imgOk ? <img src={it.postPicture} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} /> : <Icon name={it.platform} />}</span>
              <span style={{ minWidth: 0 }}>
                <span className="pcap" dir="auto">{it.postCaption || "—"}</span>
                <small><Icon name={it.platform} size="sm" />{PL[it.platform]} · {t("comment_on")}</small>
              </span>
            </>
          ) : (
            <>
              {it.postPicture && imgOk
                ? <span className="pthumb"><img src={it.postPicture} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} /></span>
                : <span className={`pthumb round dm-av av-${hue(it.authorName ?? it.author ?? "")}`} aria-hidden="true">{((it.authorName ?? it.author ?? "").match(/[\p{L}\p{N}]/u)?.[0] ?? "·").toUpperCase()}</span>}
              <span style={{ minWidth: 0 }}><b>{it.platform === "whatsapp" ? L("محادثة واتساب", "WhatsApp chat") : t("dm_label")}</b>
                <small><Icon name={it.platform} size="sm" /><bdi>{PL[it.platform]}</bdi>{(it.count ?? 1) > 1 ? ` · ${L(`${it.count} رسائل جديدة`, `${it.count} new messages`)}` : ""}{it.postPicture && imgOk ? ` · ${L("أرسل صورة", "sent a picture")}` : ""}</small></span>
            </>
          )}
          <Icon name="chevron" size="sm" className="flip" />
        </a>
      </div>
      <div className="msg-body">
        <div className="who">
          <span className="avatar">{[...(it.authorName ?? it.author ?? "·")][0]}</span>
          <span className="who-name"><b><bdi>{it.authorName ?? it.author ?? "—"}</bdi></b>{it.author && <span className="muted"> <bdi dir="ltr">@{it.author}</bdi></span>} <span className="muted num">· {when}</span></span>
          {state && <span className={`chip ${state[0]}`}><span className="dot" />{state[1]}</span>}
        </div>
        {it.platform === "whatsapp" && it.conversationId && waBot && mode && (
          <div className={`wa-mode ${mode.mode}`}>
            <span><Icon name={mode.mode === "bot" ? "sparkle" : "user"} size="sm" />
              {mode.mode === "bot" ? L("البوت يرد على هذه المحادثة", "The bot is answering this chat")
                : `${L("مع الفريق", "With the team")}${mode.by ? ` · ${users.find((u) => u.id === mode.by)?.name ?? ""}` : mode.reason && mode.reason !== "manual" && mode.reason !== "reply" ? ` · ${CAT[mode.reason] ? (lang === "ar" ? CAT[mode.reason][0] : CAT[mode.reason][1]) : mode.reason}` : ""}`}</span>
            {canEdit && <button className="chip ghost" disabled={busy} onClick={() => run(() => post("/api/whatsapp", { action: mode.mode === "bot" ? "takeover" : "handback", conversationId: it.conversationId }))}>
              {mode.mode === "bot" ? L("أتولّى المحادثة", "Take over") : L("أرجعها للبوت", "Hand back to bot")}</button>}
          </div>
        )}
        {other && open && <p className="collide" role="status"><Icon name="user" size="sm" />{L(`${other} يرد على هذه الرسالة الآن`, `${other} is replying to this right now`)}</p>}
        {it.thread && it.thread.length > 0 && (
          <div className="thread" aria-label={L("الرسائل السابقة في المحادثة", "Earlier messages in this chat")}>
            {it.thread.map((m) => (
              <div key={m.id} className="thread-pair">
                <p className="bubble small" dir="auto">{m.text}</p>
                {m.reply && <p className="bubble me small" dir="auto">{m.reply}</p>}
              </div>
            ))}
          </div>
        )}
        <p className="bubble" dir="auto">{it.text}</p>
        {it.reply && !open && <p className="bubble me" dir="auto">{it.reply}</p>}

        <div className="msg-meta">
          {canEdit ? (
            <label className="assign">
              <Icon name="user" size="sm" />
              <select value={it.assignee ?? ""} disabled={busy} onChange={(e) => run(() => act("assign", { userId: e.target.value || null }))} aria-label={L("المسؤول", "Assignee")}>
                <option value="">{L("بدون مسؤول", "Unassigned")}</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.id === me ? L(`${u.name} (أنا)`, `${u.name} (me)`) : u.name}</option>)}
              </select>
            </label>
          ) : assignee && <span className="chip"><Icon name="user" size="sm" />{assignee.name}</span>}
          {it.tags.map((tg) => (
            <span key={tg} className="chip tagchip"><Icon name="tag" size="sm" />{tg}
              {canEdit && <button aria-label={L("إزالة", "Remove")} onClick={() => run(() => act("tags", { tags: it.tags.filter((x) => x !== tg) }))}>×</button>}
            </span>
          ))}
          {canEdit && (tagging
            ? <input className="tag-input" autoFocus value={tagText} onChange={(e) => setTagText(e.target.value)} onBlur={addTag} onKeyDown={(e) => { if (e.key === "Enter") addTag(); if (e.key === "Escape") setTagging(false); }} placeholder={L("وسم", "tag")} dir="auto" />
            : <button className="chip ghost" onClick={() => setTagging(true)}><Icon name="tag" size="sm" />{L("وسم", "Tag")}</button>)}
          {it.author && <button className="chip ghost" onClick={toggleHistory}><Icon name="history" size="sm" />{L("السجل", "History")}</button>}
        </div>

        {history && (
          <div className="history">
            {history.length === 0 ? <p className="muted small">{L("لا رسائل سابقة من هذا الشخص", "No earlier messages from this person")}</p>
              : history.map((h) => (
                <div key={h.id} className="hrow">
                  <small className="muted num">{fmt(lang, h.createdAt, { day: "numeric", month: "short" })} · {h.kind === "dm" ? t("dm_label") : PL[h.platform]}</small>
                  <p dir="auto">{h.text}</p>
                  {h.reply && <p className="muted" dir="auto">↳ {h.reply}</p>}
                </div>
              ))}
          </div>
        )}

        {canEdit && open && (
          <>
            {it.reason && it.status === "needs_owner" && <p className="why" title={it.reason}>{lang === "ar" ? `يحتاجك: ${CAT[it.category ?? ""]?.[0] ?? "غير واضح"}` : it.reason}</p>}
            <div className="reply-box">
              <textarea value={text} onChange={(e) => setText(e.target.value)} onFocus={startTyping} dir="auto" placeholder={L("اكتب ردك…", "Write a reply…")} />
              {err && <p className="alert bad" role="alert">{err}</p>}
              {note && <p className="alert ok" role="status">{note}</p>}
              <div className="actions-bar">
                {saved.length > 0 && (
                  <select className="saved-pick" value="" onChange={(e) => { const s = saved.find((x) => String(x.id) === e.target.value); if (s) setText((v) => (v.trim() ? `${v.trim()}\n${s.body}` : s.body)); }} aria-label={L("ردود محفوظة", "Saved replies")}>
                    <option value="">{L("ردود محفوظة", "Saved replies")}</option>
                    {saved.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                  </select>
                )}
                <span className="spacer" />
                <button className="btn quiet sm" disabled={busy} title={L("أنشئ مهمة لهذه الرسالة", "Create a task for this message")}
                  onClick={() => run(async () => { await post("/api/tasks", { title: L(`الرد على @${it.author ?? "متابع"}`, `Follow up with @${it.author ?? "a follower"}`), note: it.text.slice(0, 300), assignee: it.assignee ?? me, subjectType: "inbox", subjectId: it.id }); setNote(L("أُنشئت المهمة", "Task created")); })}>
                  <Icon name="tasks" size="sm" />{L("مهمة", "Task")}
                </button>
                <button className="btn quiet sm" disabled={busy} onClick={() => run(() => act("complete"))}><Icon name="check" size="sm" />{L("اكتمل", "Complete")}</button>
                <button className="btn primary sm" disabled={busy || !text.trim()} onClick={() => run(() => act("send", { text }))}><Icon name="send" size="sm" className="flip" />{t("send")}</button>
              </div>
            </div>
          </>
        )}
        {canEdit && it.status === "dismissed" && <div className="actions-bar"><button className="btn quiet sm" disabled={busy} onClick={() => run(() => act("reopen"))}>{L("أعد فتحها", "Reopen")}</button></div>}
      </div>
    </article>
  );
}

export function SmartInbox({ items, lang, canEdit, users, saved, replying, me, modes = {}, waBot = false }: { items: Row[]; lang: Lang; canEdit: boolean; users: Person[]; saved: SavedReply[]; replying: Record<string, string>; me: string; modes?: Record<string, ChatMode>; waBot?: boolean }) {
  const t = translator(lang);
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [savedOpen, setSavedOpen] = useState(false);
  const [sTitle, setSTitle] = useState(""); const [sBody, setSBody] = useState(""); const [sErr, setSErr] = useState("");
  const openIds = items.filter((i) => OPEN.has(i.status)).map((i) => i.id);

  async function refresh() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/inbox/sync", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setMsg(r.ok ? L(`${j.added ?? 0} جديدة`, `${j.added ?? 0} new`) : j.message ?? t("err_generic"));
    router.refresh();
  }
  async function bulk(action: "complete" | "assign", userId?: string | null) {
    setBusy(true);
    try { await post("/api/inbox/bulk", { ids: [...sel], action, userId }); setSel(new Set()); router.refresh(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  }
  async function addSaved() {
    setSErr("");
    try { await post("/api/saved-replies", { title: sTitle, body: sBody }); setSTitle(""); setSBody(""); router.refresh(); } catch (e) { setSErr((e as Error).message); }
  }

  return (
    <div className="inbox stream">
      {canEdit && (
        <div className="stream-bar">
          {sel.size > 0 ? (
            <>
              <b className="num">{L(`${sel.size} محددة`, `${sel.size} selected`)}</b>
              <button className="btn sm" disabled={busy} onClick={() => bulk("complete")}><Icon name="check" size="sm" />{L("اكتمل", "Complete")}</button>
              <select className="saved-pick" value="" disabled={busy} onChange={(e) => e.target.value && bulk("assign", e.target.value === "-" ? null : e.target.value)} aria-label={L("إسناد", "Assign")}>
                <option value="">{L("إسناد إلى…", "Assign to…")}</option>
                <option value="-">{L("بدون مسؤول", "Unassigned")}</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
              <button className="btn quiet sm" onClick={() => setSel(new Set())}>{t("cancel")}</button>
            </>
          ) : (
            <>
              {openIds.length > 0 && <button className="btn quiet sm" onClick={() => setSel(new Set(openIds))}>{L("تحديد الكل", "Select all")}</button>}
              <button className="btn quiet sm" onClick={() => setSavedOpen((v) => !v)}><Icon name="note" size="sm" />{L("ردود محفوظة", "Saved replies")}</button>
              <span className="spacer" />
              {msg && <span className="muted num">{msg}</span>}
              <button className="btn sm" onClick={refresh} disabled={busy} aria-label={t("refresh")}><Icon name="refresh" size="sm" /><span className="lbl">{busy ? "…" : t("refresh")}</span></button>
            </>
          )}
        </div>
      )}
      {savedOpen && canEdit && (
        <section className="panel saved-panel">
          <h2>{L("ردود محفوظة", "Saved replies")}</h2>
          <p className="muted small">{L("ردود جاهزة يستخدمها الفريق. بدون أسعار: وجّههم للتطبيق.", "Ready answers the team can reuse. No prices: point people to the app.")}</p>
          <ul className="saved-list">
            {saved.map((s) => (
              <li key={s.id}><b>{s.title}</b><span dir="auto">{s.body}</span>
                <button className="icon-btn" aria-label={t("delete")} onClick={async () => { await fetch(`/api/saved-replies/${s.id}`, { method: "DELETE" }); router.refresh(); }}><Icon name="trash" size="sm" /></button>
              </li>
            ))}
          </ul>
          <div className="saved-new">
            <input className="input" value={sTitle} onChange={(e) => setSTitle(e.target.value)} placeholder={L("العنوان", "Title")} dir="auto" />
            <textarea className="textarea" value={sBody} onChange={(e) => setSBody(e.target.value)} placeholder={L("نص الرد", "Reply text")} dir="auto" />
            {sErr && <p className="alert bad">{sErr}</p>}
            <button className="btn primary sm" onClick={addSaved} disabled={!sTitle.trim() || !sBody.trim()}>{t("save")}</button>
          </div>
        </section>
      )}
      {items.length === 0 && <div className="clear"><img src="/brand/04-sleepy.png" alt="" /><div><h2>{t("inbox_empty")}</h2></div></div>}
      {items.map((it) => (
        <Item key={it.id} it={it} lang={lang} canEdit={canEdit} users={users} saved={saved} replyingName={replying[it.id]} me={me} waBot={waBot} mode={it.conversationId ? modes[it.conversationId] : undefined}
          selected={sel.has(it.id)} onSelect={(v) => setSel((s) => { const n = new Set(s); if (v) n.add(it.id); else n.delete(it.id); return n; })} />
      ))}
    </div>
  );
}
