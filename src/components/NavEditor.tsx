"use client";
// "Customize sidebar": pin any page up front and move pages up or down. Saved per person, so it follows them to any device.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";

export type NavChoice = { href: string; icon: string; label: string };

export function NavEditor({ pages, pins, defaults, lang, variant }: { pages: NavChoice[]; pins: string[]; defaults: string[]; lang: "ar" | "en"; variant: "rail" | "row" }) {
  const [open, setOpen] = useState(false);
  const label = lang === "ar" ? "تخصيص القائمة" : "Customize sidebar";
  return (
    <>
      {variant === "rail"
        ? <button type="button" className="nav-edit" onClick={() => setOpen(true)}><Icon name="pin" />{label}</button>
        : <button type="button" className="row mrow nav-edit-row" onClick={() => setOpen(true)}>
            <span className="r-main"><span className="plat"><Icon name="pin" /></span><b>{label}</b></span><Icon name="chevron" size="sm" className="flip" />
          </button>}
      {open && <EditorDialog pages={pages} pins={pins} defaults={defaults} lang={lang} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditorDialog({ pages, pins, defaults, lang, onClose }: { pages: NavChoice[]; pins: string[]; defaults: string[]; lang: "ar" | "en"; onClose: () => void }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState(pins);
  const [moved, setMoved] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const page = (h: string) => pages.find((p) => p.href === h);
  const rest = pages.filter((p) => !list.includes(p.href));
  // Home stays first; everything else moves freely.
  const move = (i: number, by: number) => {
    const j = i + by;
    if (i < 1 || j < 1 || j >= list.length) return;
    const n = [...list]; [n[i], n[j]] = [n[j], n[i]];
    setList(n); setMoved(n[j]);
  };
  async function save() {
    setBusy(true); setErr("");
    const r = await fetch("/api/me/nav", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ pins: list }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) { setErr(L("لم يُحفظ، حاول مجددًا", "Not saved, try again")); return; }
    onClose(); router.refresh();
  }
  return (
    <dialog ref={ref} className="cdialog ne" aria-labelledby="ne-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="cd-box ne-box">
        <div className="ne-head">
          <h2 id="ne-title">{L("قائمتك الجانبية", "Your sidebar")}</h2>
          <p>{L("الصفحات التي تستخدمها كل يوم، بالترتيب الذي تريده. البقية تبقى تحت «المزيد».", "The pages you use every day, in your order. The rest stay under More.")}</p>
        </div>
        <ol className="ne-list">
          {list.map((h, i) => {
            const p = page(h);
            if (!p) return null;
            return (
              <li key={h} className={moved === h ? "moved" : undefined}>
                <span className="ne-ic"><Icon name={p.icon} size="sm" /></span>
                <b>{p.label}</b>
                {i === 0 ? <small className="muted">{L("دائمًا أولًا", "Always first")}</small> : (
                  <span className="ne-btns">
                    <button type="button" className="icon-btn" disabled={i === 1} onClick={() => move(i, -1)} aria-label={L(`انقل ${p.label} لأعلى`, `Move ${p.label} up`)}><Icon name="chevron" size="sm" className="ne-up" /></button>
                    <button type="button" className="icon-btn" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={L(`انقل ${p.label} لأسفل`, `Move ${p.label} down`)}><Icon name="chevron" size="sm" className="ne-down" /></button>
                    <button type="button" className="icon-btn" onClick={() => setList((l) => l.filter((x) => x !== h))} aria-label={L(`أزل ${p.label}`, `Remove ${p.label}`)}><Icon name="close" size="sm" /></button>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        {rest.length > 0 && (
          <div className="ne-more">
            <span className="nav-label">{L("أضف إلى القائمة", "Add to the sidebar")}</span>
            <div className="ne-add">
              {rest.map((p) => (
                <button key={p.href} type="button" className="chip ghost" onClick={() => { setList((l) => [...l, p.href]); setMoved(p.href); }}>
                  <Icon name="plus" size="sm" />{p.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {err && <p className="rv-err" role="alert">{err}</p>}
        <div className="ne-act">
          <button type="button" className="btn quiet sm" onClick={() => setList(defaults)}>{L("الافتراضي", "Reset")}</button>
          <span />
          <button type="button" className="btn" onClick={onClose}>{L("إلغاء", "Cancel")}</button>
          <button type="button" className="btn primary" disabled={busy} onClick={save}>{L("احفظ", "Save")}</button>
        </div>
      </div>
    </dialog>
  );
}
