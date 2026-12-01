"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { fmt, type Lang } from "@/lib/i18n";
import type { CalNote } from "@/lib/publishing";

/** Calendar notes for the visible range (Sprout's calendar notes): holidays, launches, reminders for the team. */
export function CalNotes({ notes, lang, canEdit, defaultDay }: { notes: CalNote[]; lang: Lang; canEdit: boolean; defaultDay: string }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(defaultDay);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await fetch("/api/notes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ day, text }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.message ?? "Error"); return; }
    setText(""); setOpen(false); router.refresh();
  }
  if (!notes.length && !canEdit) return null;
  return (
    <div className="cal-notes">
      {notes.map((n) => (
        <span key={n.id} className="cnote" title={n.by ?? undefined}>
          <Icon name="note" size="sm" /><b className="num">{fmt(lang, `${n.day}T12:00:00Z`, { weekday: "short", day: "numeric" })}</b><span dir="auto">{n.text}</span>
          {canEdit && <button aria-label={L("حذف", "Delete")} onClick={async () => { await fetch(`/api/notes/${n.id}`, { method: "DELETE" }); router.refresh(); }}>×</button>}
        </span>
      ))}
      {canEdit && (open ? (
        <form className="cnote-form" onSubmit={add}>
          <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} required />
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={L("ملاحظة للفريق… مثل: اليوم الوطني", "Note for the team… e.g. National Day")} dir="auto" autoFocus required />
          <button className="btn sm primary">{L("أضف", "Add")}</button>
          <button type="button" className="btn sm quiet" onClick={() => setOpen(false)}>{L("إلغاء", "Cancel")}</button>
          {err && <span className="alert bad">{err}</span>}
        </form>
      ) : <button className="chip ghost" onClick={() => setOpen(true)}><Icon name="plus" size="sm" />{L("ملاحظة", "Note")}</button>)}
    </div>
  );
}
