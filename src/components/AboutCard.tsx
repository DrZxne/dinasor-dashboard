"use client";
import { useState } from "react";
import { Icon } from "./Icon";
import type { Lang } from "@/lib/i18n";

/** "About Dinasor": what it is, which cities, the rules. Every AI reply, caption and plan reads this text. */
export function AboutCard({ text, saved, lang, canEdit }: { text: string; saved: boolean; lang: Lang; canEdit: boolean }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [val, setVal] = useState(text);
  const [base, setBase] = useState(saved ? text : "");
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  async function save() {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/about", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: val }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setVal(j.text); setBase(j.text); setEdit(false); setMsg({ kind: "ok", text: L("تم الحفظ. الذكاء الاصطناعي يقرأ النسخة الجديدة من الآن.", "Saved. The AI reads the new version from now on.") }); }
    else setMsg({ kind: "bad", text: j.message ?? L("حدث خطأ", "Something went wrong") });
    setBusy(false);
  }
  return (
    <section className="panel stack about-card">
      <div className="about-head">
        <div><h2>{L("عن ديناصور", "About Dinasor")}</h2>
          <small className="muted">{L("المدن، طريقة الاشتراك، القواعد. كل رد وخطة يقرأ من هنا. لا تكتب أسعار.", "Cities, how it works, the rules. Every reply and plan reads this. No prices.")}</small></div>
        {canEdit && !edit && <button type="button" className="btn sm quiet" onClick={() => setEdit(true)}><Icon name="edit" size="sm" />{L("تعديل", "Edit")}</button>}
      </div>
      {edit ? (
        <>
          <textarea className="textarea about-text" dir="auto" rows={14} value={val} onChange={(e) => setVal(e.target.value)} />
          <div className="actions-bar">
            <button type="button" className="btn primary" disabled={busy || !val.trim() || val === base} onClick={save}>{busy ? <span className="spin" /> : <Icon name="check" size="sm" />}{L("حفظ", "Save")}</button>
            <button type="button" className="btn quiet" disabled={busy} onClick={() => { setVal(base || text); setEdit(false); }}>{L("إلغاء", "Cancel")}</button>
          </div>
        </>
      ) : <div className="about-text" dir="auto">{val.split(/\n/).map((l, i) => (/^#{1,3} /.test(l) ? <strong key={i}>{l.replace(/^#+ /, "")}</strong> : <span key={i}>{l || " "}</span>))}</div>}
      {msg && <p className={`alert ${msg.kind}`} role="status"><Icon name={msg.kind === "ok" ? "check" : "alert"} size="sm" />{msg.text}</p>}
    </section>
  );
}
