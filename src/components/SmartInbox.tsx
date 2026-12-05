"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { Pick } from "./Pick";
import { useConfirm } from "./Confirm";
import { translator, fmt, locale, riyadhDay, type Lang } from "@/lib/i18n";
import type { Row, SavedReply, ChatMsg, ReplyWindow } from "@/lib/engage";
import type { ChatMode } from "@/lib/whatsapp";

/** Comment actions each platform allows (mirrors CAN in lib/comment-actions). */
const CAN_ON: Record<string, { like?: true; hide?: true; delete?: true; pin?: true }> = {
  instagram: { like: true, hide: true, delete: true }, tiktok: { like: true, hide: true, pin: true }, x: { like: true, hide: true },
};
const PL: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", x: "X", snapchat: "Snapchat", whatsapp: "WhatsApp" };
type Person = { id: string; name: string };
/** Stable colour slot (0-3) for a person's initial. */
const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 4;
const initial = (s: string) => (s.match(/[\p{L}\p{N}]/u)?.[0] ?? "·").toUpperCase();
const nameOf = (it: Row) => it.authorName ?? it.author ?? "—";
const OPEN = new Set(["new", "drafted", "needs_owner", "failed"]);
/** Split view (list + chat side by side) from this width; below it the list and the chat take turns. */
const WIDE = "(min-width: 1001px)";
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

/** "38 min ago", "yesterday"; a date after a week. */
function ago(lang: Lang, iso: string): string {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale(lang), { numeric: "auto", style: "narrow" });
  if (s > -60) return rtf.format(0, "second");
  if (s > -3600) return rtf.format(Math.round(s / 60), "minute");
  if (s > -86400) return rtf.format(Math.round(s / 3600), "hour");
  if (s > -7 * 86400) return rtf.format(Math.round(s / 86400), "day");
  return fmt(lang, iso, { day: "numeric", month: "short" });
}

/** Status of a card in a word: what needs doing, or how it ended. */
function stateOf(it: Row, lang: Lang): [string, string] | null {
  const t = translator(lang);
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  return it.status === "needs_owner" ? ["failed", t("wait_owner")] : it.status === "drafted" ? ["pending", t("drafted_ai")]
    : it.status === "failed" ? ["failed", t("failed_label")] : it.status === "dismissed" ? ["published", L("مكتملة", "Completed")]
    : it.status === "sent" || it.status === "auto_sent" ? ["published", it.status === "auto_sent" ? L("رد آلي", "Auto-replied") : t("sent_label")] : null;
}

function Avatar({ it, className = "" }: { it: Row; className?: string }) {
  const n = nameOf(it);
  return (
    <span className={`cav dm-av av-${hue(n)} ${className}`} aria-hidden="true">
      {initial(n)}<span className="cnet"><Icon name={it.platform} size="sm" /></span>
    </span>
  );
}

function ChatRow({ it, lang, on, onOpen, pickable, picked, onPick }: {
  it: Row; lang: Lang; on: boolean; onOpen: () => void; pickable: boolean; picked: boolean; onPick: (v: boolean) => void;
}) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const open = OPEN.has(it.status);
  const flag = it.status === "needs_owner" || it.status === "failed" || it.status === "drafted" ? stateOf(it, lang) : null;
  return (
    <li data-row={it.id} className={`crow${on ? " on" : ""}${picked ? " sel" : ""}${open ? " unread" : ""}`}>
      {/* The whole left strip of the row is the click area, not only the little box (owner: hard to hit). */}
      {pickable && (
        <button type="button" role="checkbox" aria-checked={picked} aria-label={L("تحديد", "Select")} className="crow-pick" onClick={() => onPick(!picked)}>
          <span className={`selbox${picked ? " on" : ""}`}><Icon name="check" size="sm" /></span>
        </button>
      )}
      <button type="button" className="cbtn" onClick={onOpen} aria-current={on ? "true" : undefined}>
        <Avatar it={it} />
        <span className="cmain">
          <span className="ctop"><b><bdi>{nameOf(it)}</bdi></b>{it.author && it.authorName && <span className="muted"><bdi dir="ltr">@{it.author}</bdi></span>}</span>
          <span className="cprev" dir="auto">{it.kind === "comment" && <Icon name="note" size="sm" />}{it.text}</span>
          {(flag || (it.count ?? 1) > 1) && (
            <span className="cflags">
              {flag && <span className={`chip ${flag[0]}`}><span className="dot" />{flag[1]}</span>}
              {(it.count ?? 1) > 1 && <span className="chip num">{L(`${it.count} رسائل`, `${it.count} messages`)}</span>}
            </span>
          )}
        </span>
        <span className="cside">
          <time className="num" dateTime={it.createdAt} suppressHydrationWarning>{ago(lang, it.createdAt)}</time>
          {open && <span className="cdot" aria-label={L("مفتوحة", "Open")} />}
        </span>
      </button>
    </li>
  );
}

/** Earlier messages the card already knows, shown while the full chat loads. */
function fromCard(it: Row): ChatMsg[] {
  const out: ChatMsg[] = [];
  for (const m of it.thread ?? []) {
    out.push({ id: m.id, dir: "in", text: m.text, at: m.createdAt });
    if (m.reply) out.push({ id: `${m.id}:reply`, dir: "out", text: m.reply, at: m.createdAt });
  }
  out.push({ id: it.id, dir: "in", text: it.text, at: it.createdAt, picture: it.kind === "dm" ? it.postPicture : null });
  if (it.reply) out.push({ id: `${it.id}:reply`, dir: "out", text: it.reply, at: it.repliedAt ?? it.createdAt });
  return out;
}

function Chat({ it, lang, canEdit, users, saved, replyingName, me, mode, waBot, igLikes = false, onBack, onSent, onDone }: {
  it: Row; lang: Lang; canEdit: boolean; users: Person[]; saved: SavedReply[]; replyingName?: string; me: string; mode?: ChatMode; waBot?: boolean;
  /** Instagram linked through Facebook in Zernio: only then can its comments be liked. */ igLikes?: boolean;
  onBack: () => void; onSent: (item: Row) => void; onDone: () => void;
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
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const [win, setWin] = useState<ReplyWindow | null>(null);
  const beat = useRef<ReturnType<typeof setInterval> | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const replyBox = useRef<HTMLTextAreaElement>(null);
  const open = OPEN.has(it.status);
  // "Replying to": the message the reply (and the AI) is about. Default: their latest message.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [replyMode, setReplyMode] = useState<"reply" | "dm">("reply");
  const [aiOpen, setAiOpen] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiWarn, setAiWarn] = useState("");
  const [ask, dialog] = useConfirm();
  const state = stateOf(it, lang);

  async function run(fn: () => Promise<unknown>, refresh = true) {
    setBusy(true); setErr("");
    try { await fn(); if (refresh) router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const act = (action: string, extra: Record<string, unknown> = {}) => post(`/api/inbox/${encodeURIComponent(it.id)}`, { action, ...extra });

  // The whole chat: on open, when a newer message lands on the card, and every minute while the tab is in view.
  const load = useCallback(async () => {
    const r = await fetch(`/api/inbox/${encodeURIComponent(it.id)}/chat`).catch(() => null);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (Array.isArray(j?.msgs)) { setMsgs(j.msgs); setWin(j.window ?? null); }
  }, [it.id]);
  useEffect(() => {
    load();
    const iv = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
    return () => clearInterval(iv);
  }, [load, it.createdAt, it.status]);
  const shown = msgs ?? fromCard(it);
  const lastIn = [...shown].reverse().find((m) => m.dir === "in") ?? null;
  const target = shown.find((m) => m.id === pickedId) ?? lastIn;
  // Comments: replies and actions go to the picked comment's own item. Instagram also allows one DM per comment.
  const targetItem = it.kind === "comment" ? (target?.item ?? it.id) : it.id;
  const canDm = it.kind === "comment" && it.platform === "instagram";
  useEffect(() => { const el = body.current; if (el) el.scrollTop = el.scrollHeight; }, [shown.length]);
  // Phones: the chat replaces the list, so bring it into view.
  useEffect(() => { if (!window.matchMedia(WIDE).matches) body.current?.closest(".chat-pane")?.scrollIntoView({ block: "start" }); }, []);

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
  const send = () => run(async () => {
    const j = await post(`/api/inbox/${encodeURIComponent(targetItem)}`, { action: canDm && replyMode === "dm" ? "private_reply" : "send", text });
    if (beat.current) { clearInterval(beat.current); beat.current = null; }
    onSent({ ...it, ...(j.item ?? {}), status: j.item?.status ?? "sent", reply: j.item?.reply ?? text.trim() });
    setText("");
    await load();
  });
  // Keys (desktop): R = write a reply, E = complete, Esc = leave the reply box. J/K live in the list.
  useEffect(() => {
    if (!canEdit) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) { if (e.key === "Escape") el.blur(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || busy || document.querySelector("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      if ((k === "r" || k === "ق") && replyBox.current) { e.preventDefault(); replyBox.current.focus(); }
      else if ((k === "e" || k === "ث") && OPEN.has(it.status)) { e.preventDefault(); run(async () => { await act("complete"); onDone(); }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  /** Like, hide, delete, pin on one comment of the thread. Delete asks first. */
  async function onComment(m: ChatMsg, action: string) {
    if (!m.item) return;
    if (action === "delete" && !(await ask({ title: L("تحذف هذا التعليق من المنصة؟", "Delete this comment from the platform?"), body: L("يُحذف من حسابنا ولا يمكن التراجع.", "It's removed from our account. This can't be undone."), ok: L("حذف", "Delete"), cancel: L("إلغاء", "Cancel"), danger: true }))) return;
    await run(async () => { await post(`/api/inbox/${encodeURIComponent(m.item!)}`, { action }); await load(); });
  }
  /** The AI button: a draft for the picked message, with the person's note. Fills the box; nothing is sent. */
  async function aiDraft() {
    setAiBusy(true); setErr(""); setAiWarn("");
    try {
      const j = await post(`/api/inbox/${encodeURIComponent(targetItem)}/draft`, { focus: target?.text ?? it.text, note: aiNote });
      setText(j.reply ?? "");
      setAiWarn(j.prices ? L("المسودة فيها رقم أو سعر: عدّلها قبل الإرسال.", "The draft mentions a number or price: edit it before sending.")
        : j.wait ? L(`انتبه: ${CAT[j.category]?.[0] ?? "حالة حساسة"}، راجع الرد جيدًا.`, `Careful: ${j.reason}`) : "");
      setAiOpen(false);
    } catch (e) { setErr((e as Error).message); } finally { setAiBusy(false); }
  }
  const assignee = users.find((u) => u.id === it.assignee);
  // TikTok DMs: 10 replies within 48 h of their last message; after that TikTok refuses until they write again.
  const hoursLeft = win ? Math.ceil((Date.parse(win.closesAt) - Date.now()) / 3600_000) : 0;
  const blocked = !!win && (hoursLeft <= 0 || win.left <= 0);

  // Day separators: Today / Yesterday / the date.
  const today = riyadhDay(new Date());
  const yesterday = riyadhDay(new Date(Date.now() - 864e5));
  const dayLabel = (iso: string) => {
    const d = riyadhDay(iso);
    return d === today ? L("اليوم", "Today") : d === yesterday ? L("أمس", "Yesterday") : fmt(lang, iso, { weekday: "short", day: "numeric", month: "short" });
  };

  return (
    <section className="chat-pane" aria-label={L(`المحادثة مع ${nameOf(it)}`, `Chat with ${nameOf(it)}`)}>
      <header className="chat-head">
        <button type="button" className="icon-btn chat-back" onClick={onBack} aria-label={L("رجوع للقائمة", "Back to the list")}><Icon name="chevron" /></button>
        <Avatar it={it} />
        <div className="chat-who">
          <b><bdi>{nameOf(it)}</bdi></b>
          <small>{it.author && <bdi dir="ltr">@{it.author}</bdi>}<span><Icon name={it.platform} size="sm" />{PL[it.platform]} · {it.kind === "comment" ? L("تعليق", "Comment") : it.platform === "whatsapp" ? L("محادثة واتساب", "WhatsApp chat") : t("dm_label")}</span></small>
        </div>
        <div className="chat-head-end">
          {state && <span className={`chip ${state[0]}`}><span className="dot" />{state[1]}</span>}
          {it.permalink && <a className="icon-btn" href={it.permalink} target="_blank" rel="noreferrer" title={t("open_app")} aria-label={t("open_app")}><Icon name="link" size="sm" /></a>}
        </div>
      </header>

      <div className="chat-tools">
        {canEdit ? (
          <Pick size="sm" icon="user" label={L("المسؤول", "Assignee")} value={it.assignee ?? ""} disabled={busy} onChange={(v) => run(() => act("assign", { userId: v || null }))}
            options={[{ value: "", label: L("بدون مسؤول", "Unassigned") }, ...users.map((u) => ({ value: u.id, label: u.id === me ? L(`${u.name} (أنا)`, `${u.name} (me)`) : u.name }))]} />
        ) : assignee && <span className="chip"><Icon name="user" size="sm" />{assignee.name}</span>}
        {it.tags.map((tg) => (
          <span key={tg} className="chip tagchip"><Icon name="tag" size="sm" />{tg}
            {canEdit && <button aria-label={L("إزالة", "Remove")} onClick={() => run(() => act("tags", { tags: it.tags.filter((x) => x !== tg) }))}>×</button>}
          </span>
        ))}
        {canEdit && (tagging
          ? <input className="tag-input" autoFocus value={tagText} onChange={(e) => setTagText(e.target.value)} onBlur={addTag} onKeyDown={(e) => { if (e.key === "Enter") addTag(); if (e.key === "Escape") setTagging(false); }} placeholder={L("وسم", "tag")} dir="auto" />
          : <button className="chip ghost" onClick={() => setTagging(true)}><Icon name="tag" size="sm" />{L("وسم", "Tag")}</button>)}
        {it.author && <button className="chip ghost" aria-pressed={!!history} onClick={toggleHistory}><Icon name="history" size="sm" />{L("السجل", "History")}</button>}
        {canEdit && open && (
          <button className="chip ghost" disabled={busy} title={L("أنشئ مهمة لهذه الرسالة", "Create a task for this message")}
            onClick={() => run(async () => { await post("/api/tasks", { title: L(`الرد على @${it.author ?? "متابع"}`, `Follow up with @${it.author ?? "a follower"}`), note: it.text.slice(0, 300), assignee: it.assignee ?? me, subjectType: "inbox", subjectId: it.id }); setNote(L("أُنشئت المهمة", "Task created")); })}>
            <Icon name="tasks" size="sm" />{L("مهمة", "Task")}
          </button>
        )}
      </div>

      <div className="chat-body" ref={body}>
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
        {it.kind === "comment" && (
          <a className="chat-post" href={it.permalink ?? "#"} target="_blank" rel="noreferrer" title={t("open_app")}>
            <span className="pthumb">{it.postPicture && imgOk ? <img src={it.postPicture} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} /> : <Icon name={it.platform} />}</span>
            <span style={{ minWidth: 0 }}>
              <small>{t("comment_on")}</small>
              <span className="pcap" dir="auto">{it.postCaption || "—"}</span>
            </span>
          </a>
        )}
        {msgs === null && <p className="chat-loading muted small" role="status">{L("نحمّل المحادثة كاملة…", "Loading the whole chat…")}</p>}
        {shown.map((m, i) => (
          <div key={m.id} className="chat-line">
            {(i === 0 || riyadhDay(shown[i - 1].at) !== riyadhDay(m.at)) && <span className="chat-day" suppressHydrationWarning>{dayLabel(m.at)}</span>}
            <div className={`cmsg ${m.dir}${m.dir === "in" && target?.id === m.id && canEdit && open ? " picked" : ""}${m.hidden ? " hid" : ""}`}>
              {m.picture && <img className="cmsg-pic" src={m.picture} alt={L("صورة مرسلة", "Sent picture")} loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />}
              {m.text && (m.dir === "in" && canEdit
                ? <button type="button" className="bubble pickable" dir="auto" aria-pressed={target?.id === m.id} title={L("اختر هذه الرسالة للرد عليها", "Reply to this message")} onClick={() => setPickedId(m.id)}>{m.text}</button>
                : <p className={`bubble${m.dir === "out" ? " me" : ""}`} dir="auto">{m.text}</p>)}
              <span className="cmsg-meta">
                <time className="num" dateTime={m.at}>{fmt(lang, m.at, { hour: "2-digit", minute: "2-digit", hour12: false })}</time>
                {m.hidden && <span className="cm-flag"><Icon name="eyeoff" size="sm" />{L("مخفي", "Hidden")}</span>}
                {m.pinned && <span className="cm-flag"><Icon name="pin" size="sm" />{L("مثبّت", "Pinned")}</span>}
                {canEdit && m.item && CAN_ON[it.platform] && (
                  <span className="cm-acts">
                    {CAN_ON[it.platform].like && (it.platform !== "instagram" || igLikes) && <button type="button" className={`cm-act like${m.liked ? " on" : ""}`} disabled={busy} aria-pressed={!!m.liked} title={m.liked ? L("إلغاء الإعجاب", "Unlike") : L("إعجاب", "Like")} onClick={() => onComment(m, m.liked ? "unlike" : "like")}><Icon name="heart" size="sm" />{m.liked && <span className="cm-lbl">{L("أعجبنا", "Liked")}</span>}</button>}
                    {CAN_ON[it.platform].hide && <button type="button" className={`cm-act${m.hidden ? " on" : ""}`} disabled={busy} aria-pressed={!!m.hidden} title={m.hidden ? L("إظهار", "Unhide") : L("إخفاء", "Hide")} onClick={() => onComment(m, m.hidden ? "unhide" : "hide")}><Icon name={m.hidden ? "eye" : "eyeoff"} size="sm" /></button>}
                    {CAN_ON[it.platform].pin && <button type="button" className={`cm-act${m.pinned ? " on" : ""}`} disabled={busy} aria-pressed={!!m.pinned} title={m.pinned ? L("إلغاء التثبيت", "Unpin") : L("تثبيت", "Pin")} onClick={() => onComment(m, m.pinned ? "unpin" : "pin")}><Icon name="pin" size="sm" /></button>}
                    {canDm && <button type="button" className="cm-act" disabled={busy} title={L("رد في الخاص", "Reply in DM")} onClick={() => { setPickedId(m.id); setReplyMode("dm"); }}><Icon name="send" size="sm" className="flip" /></button>}
                    {CAN_ON[it.platform].delete && <button type="button" className="cm-act danger" disabled={busy} title={L("حذف", "Delete")} onClick={() => onComment(m, "delete")}><Icon name="trash" size="sm" /></button>}
                  </span>
                )}
              </span>
            </div>
          </div>
        ))}
      </div>

      <footer className="chat-foot">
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
        {it.reason && it.status === "needs_owner" && <p className="why" title={it.reason}>{lang === "ar" ? `يحتاجك: ${CAT[it.category ?? ""]?.[0] ?? "غير واضح"}` : it.reason}</p>}
        {canEdit && open && win && (blocked
          ? <p className="alert bad" role="status">{hoursLeft <= 0
            ? L("انتهت مهلة الرد في تيك توك (48 ساعة). تقدر ترد إذا راسلك مرة ثانية.", "TikTok's 48-hour reply window has closed. You can reply once they message again.")
            : L("استخدمت الردود العشرة المسموحة في تيك توك. تقدر ترد إذا راسلك مرة ثانية.", "You've used TikTok's 10 replies. You can reply once they message again.")}</p>
          : <p className="tt-window muted num" role="status"><Icon name="clock" size="sm" />{L(`باقي ${win.left} من 10 ردود في تيك توك · تنتهي المهلة بعد ${hoursLeft} ساعة`, `${win.left} of 10 TikTok replies left · window closes in ${hoursLeft}h`)}</p>)}
        {err && <p className="alert bad" role="alert">{err}</p>}
        {note && <p className="alert ok" role="status">{note}</p>}
        {canEdit && open && (
          <div className="reply-box">
            {target && target.text && (
              <div className="replying-to">
                <span className="muted small">{replyMode === "dm" && canDm ? L("رد في الخاص على:", "DM reply to:") : L("الرد على:", "Replying to:")}</span>
                <bdi className="rt-text" dir="auto">{target.text}</bdi>
                {pickedId && <button type="button" className="icon-btn" aria-label={L("الرجوع لآخر رسالة", "Back to their latest message")} onClick={() => setPickedId(null)}><Icon name="close" size="sm" /></button>}
              </div>
            )}
            {canDm && (
              <div className="rb-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={replyMode === "reply"} onClick={() => setReplyMode("reply")}>{L("رد", "Reply")}</button>
                <button type="button" role="tab" aria-selected={replyMode === "dm"} onClick={() => setReplyMode("dm")}>{L("رد في الخاص", "Reply in DM")}</button>
              </div>
            )}
            {aiOpen && (
              <div className="ai-panel">
                <textarea value={aiNote} onChange={(e) => setAiNote(e.target.value)} dir="auto" rows={2} autoFocus
                  placeholder={L("وضّح الرسالة أو كيف تبغى الرد (اختياري)… مثل: يقصد الفرع في الخبر، رد بلطف", "Explain the message or how to answer (optional)… e.g. they mean the Khobar café, keep it warm")} />
                <div className="actions-bar">
                  <button type="button" className="btn quiet sm" onClick={() => setAiOpen(false)}>{L("إلغاء", "Cancel")}</button>
                  <button type="button" className="btn primary sm" disabled={aiBusy} onClick={aiDraft}><Icon name="sparkle" size="sm" />{aiBusy ? L("يكتب…", "Writing…") : L("اكتب الرد", "Write the reply")}</button>
                </div>
              </div>
            )}
            {aiWarn && <p className="alert wait small" role="status">{aiWarn}</p>}
            <textarea ref={replyBox} value={text} onChange={(e) => setText(e.target.value)} onFocus={startTyping} dir="auto" placeholder={L("اكتب ردك…", "Write a reply…")}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && text.trim() && !busy && !blocked) send(); }} />
            <div className="actions-bar">
              {saved.length > 0 && (
                <Pick size="sm" icon="note" up label={L("ردود محفوظة", "Saved replies")} placeholder={L("ردود محفوظة", "Saved replies")} value=""
                  onChange={(id) => { const s = saved.find((x) => String(x.id) === id); if (s) setText((v) => (v.trim() ? `${v.trim()}\n${s.body}` : s.body)); }}
                  options={saved.map((s) => ({ value: String(s.id), label: s.title }))} />
              )}
              <button type="button" className={`btn quiet sm ai-btn${aiOpen ? " on" : ""}`} disabled={busy || aiBusy} aria-expanded={aiOpen} onClick={() => setAiOpen((v) => !v)}
                title={L("يكتب الذكاء الاصطناعي ردًا على الرسالة المختارة", "AI writes a reply to the picked message")}><Icon name="sparkle" size="sm" />AI</button>
              <span className="spacer" />
              <small className="kbd-hint" aria-hidden="true"><kbd>R</kbd> {L("رد", "reply")} · <kbd>E</kbd> {L("اكتمل", "done")} · <kbd>J</kbd><kbd>K</kbd> {L("التالي", "next")} · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> {L("إرسال", "send")}</small>
              <button className="btn quiet sm" disabled={busy} title={L("اكتمل (E)", "Complete (E)")} onClick={() => run(async () => { await act("complete"); onDone(); })}><Icon name="check" size="sm" />{L("اكتمل", "Complete")}</button>
              <button className="btn primary sm" disabled={busy || !text.trim() || blocked} onClick={send}><Icon name="send" size="sm" className="flip" />{t("send")}</button>
            </div>
          </div>
        )}
        {canEdit && it.status === "dismissed" && <div className="actions-bar"><button className="btn quiet sm" disabled={busy} onClick={() => run(() => act("reopen"))}>{L("أعد فتحها", "Reopen")}</button></div>}
      </footer>
      {dialog}
    </section>
  );
}

export function SmartInbox({ items, lang, canEdit, users, saved, replying, me, modes = {}, waBot = false, igLikes = false, initial: first }: {
  items: Row[]; lang: Lang; canEdit: boolean; users: Person[]; saved: SavedReply[]; replying: Record<string, string>; me: string;
  modes?: Record<string, ChatMode>; waBot?: boolean; igLikes?: boolean; initial?: string;
}) {
  const t = translator(lang);
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [savedOpen, setSavedOpen] = useState(false);
  const [sTitle, setSTitle] = useState(""); const [sBody, setSBody] = useState(""); const [sErr, setSErr] = useState("");
  const [openId, setOpenId] = useState<string | null>(first && items.some((i) => i.id === first) ? first : null);
  // A chat that just got its answer drops out of the "open" list; keep showing it until the next pick.
  const [snap, setSnap] = useState<Row | null>(null);
  const openIds = items.filter((i) => OPEN.has(i.status)).map((i) => i.id);
  const cur = (openId && items.find((i) => i.id === openId)) || (snap && snap.id === openId ? snap : null);

  // Wide screens open the first chat straight away (like Zernio); phones start on the list.
  useEffect(() => {
    if (!openId && items[0] && window.matchMedia(WIDE).matches) setOpenId(items[0].id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id: string | null) => { setOpenId(id); setSnap(null); };
  /** After Complete or a reply: on to the next open chat (phones go back to the list). */
  function advance(id: string) {
    if (!window.matchMedia(WIDE).matches) { pick(null); return; }
    const i = items.findIndex((x) => x.id === id);
    const open = (x: Row) => OPEN.has(x.status) && x.id !== id;
    const next = items.slice(i + 1).find(open) ?? items.slice(0, Math.max(0, i)).reverse().find(open) ?? null;
    pick(next?.id ?? null);
  }
  // J / K: next / previous chat in the list (desktop).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("[role=dialog]") || !window.matchMedia(WIDE).matches) return;
      const k = e.key.toLowerCase(), step = k === "j" || k === "ت" ? 1 : k === "k" || k === "ن" ? -1 : 0;
      if (!step || !items.length) return;
      e.preventDefault();
      const i = items.findIndex((x) => x.id === openId);
      const next = items[Math.min(items.length - 1, Math.max(0, i + step))];
      if (next) { pick(next.id); document.querySelector(`[data-row="${CSS.escape(next.id)}"]`)?.scrollIntoView({ block: "nearest" }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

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
    <div className="stream">
      {canEdit && (
        <div className="stream-bar">
          {sel.size > 0 ? (
            <>
              <b className="num">{L(`${sel.size} محددة`, `${sel.size} selected`)}</b>
              <button className="btn sm" disabled={busy} onClick={() => bulk("complete")}><Icon name="check" size="sm" />{L("اكتمل", "Complete")}</button>
              <Pick size="sm" icon="user" label={L("إسناد", "Assign")} placeholder={L("إسناد إلى…", "Assign to…")} value="" disabled={busy}
                onChange={(v) => bulk("assign", v === "-" ? null : v)}
                options={[{ value: "-", label: L("بدون مسؤول", "Unassigned") }, ...users.map((u) => ({ value: u.id, label: u.name }))]} />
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
      {items.length === 0 && !cur ? <div className="clear"><img src="/brand/04-sleepy.png" alt="" /><div><h2>{t("inbox_empty")}</h2></div></div> : (
        <div className={`chat-split${cur ? " has-open" : ""}`}>
          <ul className="chat-list" aria-label={L("المحادثات", "Conversations")}>
            {items.map((it) => (
              <ChatRow key={it.id} it={it} lang={lang} on={it.id === cur?.id} onOpen={() => pick(it.id)}
                pickable={canEdit && OPEN.has(it.status)} picked={sel.has(it.id)}
                onPick={(v) => setSel((s) => { const n = new Set(s); if (v) n.add(it.id); else n.delete(it.id); return n; })} />
            ))}
          </ul>
          {cur ? (
            <Chat key={cur.id} it={cur} lang={lang} canEdit={canEdit} users={users} saved={saved} replyingName={replying[cur.id]} me={me} waBot={waBot} igLikes={igLikes}
              mode={cur.conversationId ? modes[cur.conversationId] : undefined}
              onBack={() => pick(null)} onSent={(item) => { setSnap(item); const id = item.id; setTimeout(() => { if (window.matchMedia(WIDE).matches) advance(id); }, 900); }} onDone={() => advance(cur.id)} />
          ) : (
            <div className="chat-pane chat-empty"><img src="/brand/04-sleepy.png" alt="" /><p className="muted">{L("اختر محادثة لتظهر كاملة هنا", "Pick a chat to see all of it here")}</p></div>
          )}
        </div>
      )}
    </div>
  );
}
