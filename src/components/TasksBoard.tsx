"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { DatePicker } from "./DatePicker";
import { fmt, type Lang } from "@/lib/i18n";
import type { Task } from "@/lib/tasks";

type Person = { id: string; name: string };

export function TasksBoard({ tasks, users, me, today, lang, canEdit, showForm }: { tasks: Task[]; users: Person[]; me: string; today: string; lang: Lang; canEdit: boolean; showForm: boolean }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState(me);
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(url: string, method: string, data?: unknown) {
    setBusy(true); setErr("");
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: data ? JSON.stringify(data) : undefined });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(j.message ?? L("حدث خطأ، حاول مجددًا", "Something went wrong, try again")); return false; }
    router.refresh(); return true;
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await call("/api/tasks", "POST", { title, assignee: assignee || null, due: due || null, note })) { setTitle(""); setDue(""); setNote(""); }
  }
  const dueLabel = (d: string) => (d === today ? L("اليوم", "Today") : fmt(lang, `${d}T12:00:00Z`, { weekday: "short", day: "numeric", month: "short" }));

  return (
    <div className="tasks">
      {canEdit && showForm && (
        <form className="panel task-new" onSubmit={add}>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={L("مهمة جديدة… مثل: صوّر ريلز مقهى الخبر", "New task… e.g. Film the Khobar café reel")} dir="auto" required />
          <div className="task-opts">
            <label className="field"><span>{L("لمن", "Assign to")}</span>
              <select className="select" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                <option value="">{L("بدون مسؤول", "Unassigned")}</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </label>
            <div className="field"><span>{L("الموعد", "Due")}</span><DatePicker lang={lang} value={due} onChange={setDue} clearable placeholder={L("بدون موعد", "No due date")} /></div>
            <label className="field grow"><span>{L("ملاحظة", "Note")}</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} dir="auto" /></label>
            <button className="btn primary" disabled={busy || !title.trim()}><Icon name="plus" size="sm" />{L("أضف", "Add")}</button>
          </div>
          {err && <p className="alert bad" role="alert">{err}</p>}
        </form>
      )}
      {tasks.length === 0 ? (
        <div className="clear"><img src="/brand/04-sleepy.png" alt="" /><div><h2>{L("لا مهام هنا", "Nothing here")}</h2><p>{L("المهام التي تُسند إليك تظهر هنا.", "Tasks assigned to you show up here.")}</p></div></div>
      ) : (
        <ul className="task-list panel">
          {tasks.map((t) => {
            const late = t.status === "open" && t.due && t.due < today;
            return (
              <li key={t.id} className={`task${t.status === "done" ? " done" : ""}`}>
                <button className="tick" disabled={!canEdit || busy} aria-label={t.status === "done" ? L("أعد فتحها", "Reopen") : L("تمت", "Mark done")}
                  onClick={() => call(`/api/tasks/${t.id}`, "PATCH", { status: t.status === "done" ? "open" : "done" })}>
                  {t.status === "done" && <Icon name="check" size="sm" />}
                </button>
                <div className="task-main">
                  <b dir="auto">{t.title}</b>
                  {t.note && <p className="muted small" dir="auto">{t.note}</p>}
                  <div className="task-meta">
                    {t.assigneeName && <span className="chip"><Icon name="user" size="sm" />{t.assigneeName}</span>}
                    {t.due && <span className={`chip ${late ? "failed" : t.due === today ? "pending" : ""}`}><Icon name="clock" size="sm" />{dueLabel(t.due)}</span>}
                    {t.subjectType === "inbox" && t.subjectId && <Link className="chip ghost" href={`/inbox?id=${encodeURIComponent(t.subjectId)}`}><Icon name="inbox" size="sm" />{L("الرسالة", "Message")}</Link>}
                    {t.subjectType === "post" && t.subjectId && <Link className="chip ghost" href={`/posts/${t.subjectId}`}><Icon name="calendar" size="sm" />{L("المنشور", "Post")}</Link>}
                    {t.createdByName && <span className="muted small">{L(`من ${t.createdByName}`, `from ${t.createdByName}`)}</span>}
                  </div>
                </div>
                {canEdit && (
                  <div className="task-act">
                    <select className="saved-pick" value={t.assignee ?? ""} disabled={busy} onChange={(e) => call(`/api/tasks/${t.id}`, "PATCH", { assignee: e.target.value || null })} aria-label={L("لمن", "Assign to")}>
                      <option value="">{L("بدون مسؤول", "Unassigned")}</option>
                      {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                    <button className="icon-btn" aria-label={L("حذف", "Delete")} disabled={busy} onClick={() => call(`/api/tasks/${t.id}`, "DELETE")}><Icon name="trash" size="sm" /></button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
