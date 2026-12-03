"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { Pick } from "./Pick";
import { DatePicker } from "./DatePicker";
import { useConfirm } from "./Confirm";
import { useSelection, SelectBox, BulkBar } from "./Bulk";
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
  const sel = useSelection<number>();
  const [ask, dialog] = useConfirm();
  const picked = tasks.filter((t) => sel.picked.has(t.id));
  const openOnes = picked.filter((t) => t.status === "open"), doneOnes = picked.filter((t) => t.status === "done");
  async function bulk(action: "done" | "open" | "delete", ids: number[]) {
    if (action === "delete" && !(await ask({ title: L(`حذف ${ids.length} مهمة؟`, `Delete ${ids.length} tasks?`), body: L("لا يمكن التراجع عن الحذف.", "This can't be undone."),
      ok: L("احذف", "Delete"), cancel: L("إلغاء", "Cancel"), danger: true }))) return;
    if (await call("/api/tasks/bulk", "POST", { action, ids })) sel.stop();
  }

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
      {dialog}
      {canEdit && showForm && (
        <form className="panel task-new" onSubmit={add}>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={L("مهمة جديدة… مثل: صوّر ريلز مقهى الخبر", "New task… e.g. Film the Khobar café reel")} dir="auto" required />
          <div className="task-opts">
            <div className="field"><span>{L("لمن", "Assign to")}</span>
              <Pick label={L("لمن", "Assign to")} icon="user" value={assignee} onChange={setAssignee}
                options={[{ value: "", label: L("بدون مسؤول", "Unassigned") }, ...users.map((u) => ({ value: u.id, label: u.name }))]} />
            </div>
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
        <>
        {canEdit && (
          <div className="list-tools">
            {!sel.on && <button type="button" className="btn sm" onClick={sel.start}><Icon name="check" size="sm" />{L("تحديد", "Select")}</button>}
          </div>
        )}
        <ul className={`task-list panel${sel.on ? " selecting" : ""}`}>
          {tasks.map((t) => {
            const late = t.status === "open" && t.due && t.due < today;
            return (
              <li key={t.id} className={`task${t.status === "done" ? " done" : ""}${sel.picked.has(t.id) ? " picked" : ""}`} onClick={sel.on ? () => sel.toggle(t.id) : undefined}>
                {sel.on ? <SelectBox on={sel.picked.has(t.id)} onToggle={() => sel.toggle(t.id)} label={t.title} /> : <button className="tick" disabled={!canEdit || busy} aria-label={t.status === "done" ? L("أعد فتحها", "Reopen") : L("تمت", "Mark done")}
                  onClick={() => call(`/api/tasks/${t.id}`, "PATCH", { status: t.status === "done" ? "open" : "done" })}>
                  {t.status === "done" && <Icon name="check" size="sm" />}
                </button>}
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
                {canEdit && !sel.on && (
                  <div className="task-act">
                    <Pick size="sm" icon="user" align="end" label={L("لمن", "Assign to")} value={t.assignee ?? ""} disabled={busy}
                      onChange={(v) => call(`/api/tasks/${t.id}`, "PATCH", { assignee: v || null })}
                      options={[{ value: "", label: L("بدون مسؤول", "Unassigned") }, ...users.map((u) => ({ value: u.id, label: u.name }))]} />
                    <button className="icon-btn" aria-label={L("حذف", "Delete")} disabled={busy} onClick={() => call(`/api/tasks/${t.id}`, "DELETE")}><Icon name="trash" size="sm" /></button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        </>
      )}
      {sel.on && (
        <BulkBar lang={lang} count={picked.length} allPicked={picked.length === tasks.length} onAll={() => sel.setAll(tasks.map((t) => t.id))} onClose={sel.stop} msg={err}>
          {(openOnes.length > 0 || doneOnes.length === 0) && <button type="button" className="btn primary sm" disabled={busy || openOnes.length === 0} onClick={() => bulk("done", openOnes.map((t) => t.id))}><Icon name="check" size="sm" />{L("تمت", "Mark done")}</button>}
          {doneOnes.length > 0 && <button type="button" className="btn sm" disabled={busy} onClick={() => bulk("open", doneOnes.map((t) => t.id))}>{L("أعد فتحها", "Reopen")}</button>}
          <button type="button" className="btn sm danger" disabled={busy || picked.length === 0} onClick={() => bulk("delete", picked.map((t) => t.id))}><Icon name="trash" size="sm" />{L("احذف", "Delete")}</button>
        </BulkBar>
      )}
    </div>
  );
}
