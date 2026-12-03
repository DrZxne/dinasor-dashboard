"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { useConfirm } from "./Confirm";
import { fmt, type Lang } from "@/lib/i18n";
import type { Asset } from "@/lib/publishing";

function Card({ a, lang, canEdit }: { a: Asset; lang: Lang; canEdit: boolean }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [name, setName] = useState(a.name ?? "");
  const [tags, setTags] = useState(a.tags.join(", "));
  const [saved, setSaved] = useState(false);
  const [ask, dialog] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const video = a.mime.startsWith("video/");
  async function save() {
    const r = await fetch(`/api/assets/${a.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, tags: tags.split(/[,،]/) }) });
    if (r.ok) { setSaved(true); setTimeout(() => setSaved(false), 1500); router.refresh(); }
  }
  async function remove() {
    if (!(await ask({ title: L("تحذف هذا الملف من المكتبة؟", "Delete this file from the library?"), danger: true, ok: L("حذف", "Delete"), cancel: L("إلغاء", "Cancel"),
      body: a.uses ? L("هذا الملف مستخدم في منشورات منشورة. سيختفي من معاينتها هنا فقط.", "This file is in published posts. It will only disappear from their preview here.") : undefined }))) return;
    setBusy(true); setErr("");
    const r = await fetch(`/api/assets/${a.id}`, { method: "DELETE" });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) router.refresh();
    else if (j.error === "in_use") setErr(j.waiting > 1
      ? L(`هذا الملف مستخدم في ${j.waiting} منشورات لم تُنشر بعد. أزله منها أولًا.`, `${j.waiting} posts that haven't gone out yet use this file. Remove it from them first.`)
      : L("هذا الملف مستخدم في منشور لم يُنشر بعد. أزله منه أولًا.", "A post that hasn't gone out yet uses this file. Remove it from that post first."));
    else setErr(j.message ?? L("تعذّر الحذف", "Couldn't delete it"));
  }
  const dirty = name !== (a.name ?? "") || tags !== a.tags.join(", ");
  return (
    <figure className="asset">
      {dialog}
      <a className="aframe" href={`/media/${a.id}`} target="_blank" rel="noreferrer">
        {video ? <video src={`/media/${a.id}`} muted preload="metadata" playsInline /> : <img src={`/media/${a.id}`} alt={a.name ?? ""} loading="lazy" />}
        {video && <span className="abadge"><Icon name="play" size="sm" />{L("فيديو", "Video")}</span>}
      </a>
      {canEdit && <button className="adel" disabled={busy} onClick={remove} aria-label={L("حذف", "Delete")} title={L("حذف", "Delete")}><Icon name="trash" size="sm" /></button>}
      <figcaption>
        {canEdit ? (
          <>
            <input className="aname" value={name} onChange={(e) => setName(e.target.value)} placeholder={L("بدون اسم", "Untitled")} dir="auto" onKeyDown={(e) => e.key === "Enter" && save()} />
            <input className="atags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder={L("وسوم، مفصولة بفواصل", "tags, comma separated")} dir="auto" onKeyDown={(e) => e.key === "Enter" && save()} />
          </>
        ) : <b dir="auto">{a.name ?? L("بدون اسم", "Untitled")}</b>}
        <span className="ameta">
          <small className="muted num">{fmt(lang, a.createdAt, { day: "numeric", month: "short" })} · {a.uses ? L(`في ${a.uses} منشور`, `in ${a.uses} post${a.uses > 1 ? "s" : ""}`) : L("غير مستخدم", "unused")}</small>
          {canEdit && dirty && <button className="btn sm" onClick={save}>{L("حفظ", "Save")}</button>}
          {saved && <span className="muted small"><Icon name="check" size="sm" /></span>}
          {canEdit && !dirty && <Link className="btn quiet sm" href={`/compose?media=${a.id}&mime=${encodeURIComponent(a.mime)}`}>{L("استخدمه", "Use")}</Link>}
        </span>
        {err && <p className="alert bad small" role="alert">{err}</p>}
      </figcaption>
    </figure>
  );
}

export function AssetGrid({ assets, lang, canEdit }: { assets: Asset[]; lang: Lang; canEdit: boolean }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setErr("");
    for (const f of Array.from(files)) {
      const fd = new FormData(); fd.append("file", f);
      const r = await fetch("/api/media", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.message ?? L("تعذّر الرفع", "Upload failed")); break; }
      if (j.media?.id) await fetch(`/api/assets/${j.media.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: f.name.replace(/\.[^.]+$/, "") }) });
    }
    setBusy(false); router.refresh();
  }
  return (
    <>
      {canEdit && (
        <div className="actions-bar" style={{ marginBottom: 16 }}>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime" multiple hidden onChange={(e) => upload(e.target.files)} />
          <button className="btn primary" disabled={busy} onClick={() => input.current?.click()}><Icon name="upload" size="sm" />{busy ? L("جارٍ الرفع…", "Uploading…") : L("ارفع ملفات", "Upload files")}</button>
          {err && <span className="alert bad">{err}</span>}
        </div>
      )}
      {assets.length === 0 ? <p className="empty-line">{L("لا ملفات هنا بعد", "No files here yet")}</p> : <div className="assets">{assets.map((a) => <Card key={a.id} a={a} lang={lang} canEdit={canEdit} />)}</div>}
    </>
  );
}
