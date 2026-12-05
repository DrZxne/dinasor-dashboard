"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { Pick } from "./Pick";
import { FileDrop } from "./FileDrop";
import { fmt, type Lang } from "@/lib/i18n";
import type { Cafe } from "@/lib/cafes";

// Eastern Province cities a partner café can be in (the label is what the team sees; the English name is stored).
const CITIES: [string, string][] = [["Khobar", "الخبر"], ["Dammam", "الدمام"], ["Saihat", "سيهات"], ["Qatif", "القطيف"], ["Dhahran", "الظهران"], ["Jubail", "الجبيل"], ["Al-Ahsa", "الأحساء"]];
const TONES = ["bean", "kraft", "sage"];
const tone = (s: string) => TONES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
const initials = (name: string) => name.replace(/coffee|cafe|café|roasters?|كوفي|قهوة|مقهى/gi, "").trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => [...w][0] ?? "").join("").toUpperCase() || [...name][0];

type View = "all" | "nologo" | "left";

export function CafeList({ cafes: initial, lang, canEdit, isAdmin, syncedAt, syncError, sheet, hasBundle }: {
  cafes: Cafe[]; lang: Lang; canEdit: boolean; isAdmin: boolean; syncedAt: string | null; syncError: string | null; sheet: string; hasBundle: boolean;
}) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [cafes, setCafes] = useState(initial);
  const [q, setQ] = useState("");
  const [view, setView] = useState<View>("all");
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(syncError ? { kind: "bad", text: syncError } : null);
  const [link, setLink] = useState<string | null>(null);

  const partners = cafes.filter((c) => c.active), left = cafes.filter((c) => !c.active), noLogo = partners.filter((c) => !c.logoMediaId);
  const shown = useMemo(() => {
    const base = view === "left" ? left : view === "nologo" ? noLogo : partners;
    const s = q.trim().toLowerCase();
    return s ? base.filter((c) => `${c.name} ${c.city ?? ""} ${c.instagram ?? ""}`.toLowerCase().includes(s)) : base;
  }, [cafes, q, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const cityLabel = (c: string | null) => (c ? (CITIES.find(([en]) => en === c)?.[lang === "ar" ? 1 : 0] ?? c) : null);
  const put = (c: Cafe) => setCafes((cur) => cur.map((x) => (x.id === c.id ? c : x)));

  async function call(url: string, method: string, body?: unknown) {
    const r = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message ?? L("حدث خطأ", "Something went wrong"));
    return j;
  }
  async function sync(newSheet?: string) {
    setBusy("sync"); setMsg(null);
    try {
      const j = await call("/api/cafes", "POST", newSheet ? { sheet: newSheet } : {});
      setCafes(j.cafes); setLink(null);
      const bits = [L(`${j.total} مقهى في الورقة`, `${j.total} cafés in the sheet`), j.added.length && L(`${j.added.length} جديد`, `${j.added.length} new`), j.left.length && L(`${j.left.length} خرج`, `${j.left.length} left`)].filter(Boolean);
      setMsg({ kind: "ok", text: bits.join(" · ") }); router.refresh();
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); }
    setBusy("");
  }
  async function save(c: Cafe, p: Partial<{ city: string | null; instagram: string | null; logoMediaId: string | null }>) {
    setBusy(`s${c.id}`); setMsg(null);
    try { put((await call(`/api/cafes/${c.id}`, "PATCH", p)).cafe); } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); }
    setBusy("");
  }
  async function find(c: Cafe, quiet = false): Promise<boolean> {
    if (!quiet) { setBusy(`f${c.id}`); setMsg(null); }
    try { put((await call(`/api/cafes/${c.id}`, "POST")).cafe); return true; }
    catch (e) { if (!quiet) setMsg({ kind: "bad", text: (e as Error).message }); return false; }
    finally { if (!quiet) setBusy(""); }
  }
  async function findAll() {
    const todo = noLogo.filter((c) => c.instagram);
    setBusy("all"); setMsg(null);
    let ok = 0;
    for (const c of todo) if (await find(c, true)) ok++;
    setMsg(ok ? { kind: "ok", text: L(`وجدنا ${ok} شعار`, `Found ${ok} logos`) } : { kind: "bad", text: L("ما وجدنا شعارات. تأكد أن انستقرام مربوط في bundle.social عبر فيسبوك.", "No logos found. Check that Instagram is connected in bundle.social with Facebook login.") });
    setBusy("");
  }
  async function upload(c: Cafe, f: File) {
    setBusy(`u${c.id}`); setMsg(null);
    try {
      const fd = new FormData(); fd.set("file", f);
      const r = await fetch("/api/media", { method: "POST", body: fd }); const j = await r.json();
      if (!r.ok) throw new Error(j.message ?? "Upload failed");
      put((await call(`/api/cafes/${c.id}`, "PATCH", { logoMediaId: j.media.id })).cafe);
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); }
    setBusy("");
  }

  return (
    <div className="stack">
      <section className="panel cafe-bar">
        <div className="cafe-sync">
          <span className={`dot-live ${syncError ? "bad" : ""}`} aria-hidden="true" />
          <small className="muted">{syncedAt ? L(`تتحدّث من الورقة كل ساعة · آخر مرة ${fmt(lang, syncedAt, { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" })}`, `Updates from the sheet every hour · last ${fmt(lang, syncedAt, { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" })}`) : L("لم تتم المزامنة بعد", "Not synced yet")}</small>
        </div>
        <div className="actions-bar">
          {canEdit && <button type="button" className="btn sm dark" disabled={!!busy} onClick={() => sync()}>{busy === "sync" ? <span className="spin" /> : <Icon name="refresh" size="sm" />}{L("مزامنة الآن", "Sync now")}</button>}
          <a className="btn sm quiet" href={sheet} target="_blank" rel="noreferrer"><Icon name="link" size="sm" />{L("افتح الورقة", "Open sheet")}</a>
          {isAdmin && link === null && <button type="button" className="btn sm quiet" onClick={() => setLink(sheet)}>{L("غيّر الرابط", "Change link")}</button>}
        </div>
        {link !== null && (
          <form className="actions-bar cafe-link" onSubmit={(e) => { e.preventDefault(); sync(link); }}>
            <input className="input" dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" />
            <button className="btn sm primary" disabled={!!busy || !link.trim()}>{L("احفظ وزامن", "Save and sync")}</button>
            <button type="button" className="btn sm quiet" onClick={() => setLink(null)}>{L("إلغاء", "Cancel")}</button>
          </form>
        )}
      </section>

      <div className="cafe-tools">
        <label className="search-box"><Icon name="search" size="sm" /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L("ابحث عن مقهى", "Search cafés")} dir="auto" /></label>
        <div className="seg" role="group" aria-label={L("عرض", "Show")}>
          <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")}>{L("الشركاء", "Partners")} <span className="num">{partners.length}</span></button>
          <button type="button" aria-pressed={view === "nologo"} onClick={() => setView("nologo")}>{L("بدون شعار", "No logo")} <span className="num">{noLogo.length}</span></button>
          {left.length > 0 && <button type="button" aria-pressed={view === "left"} onClick={() => setView("left")}>{L("خرجوا", "Left")} <span className="num">{left.length}</span></button>}
        </div>
        {canEdit && view === "nologo" && noLogo.some((c) => c.instagram) && hasBundle && (
          <button type="button" className="btn sm quiet" disabled={!!busy} onClick={findAll}>{busy === "all" ? <span className="spin" /> : <Icon name="sparkle" size="sm" />}{L("ابحث عن الشعارات", "Find logos")}</button>
        )}
      </div>

      {msg && <p className={`alert ${msg.kind}`} role="status"><Icon name={msg.kind === "ok" ? "check" : "alert"} size="sm" />{msg.text}</p>}

      {shown.length === 0 ? (
        <section className="panel"><p className="muted">{cafes.length ? L("لا يوجد شيء هنا", "Nothing here") : L("اضغط «مزامنة الآن» لجلب المقاهي من الورقة.", "Press Sync now to bring in the cafés from the sheet.")}</p></section>
      ) : (
        <ul className="cafe-grid">
          {shown.map((c) => {
            const isOpen = open === c.id;
            return (
              <li key={c.id} className={`cafe-card ${isOpen ? "open" : ""} ${c.active ? "" : "gone"}`}>
                <button type="button" className="cafe-main" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)}>
                  {c.logoMediaId ? <img className="cafe-logo" src={`/media/${c.logoMediaId}`} alt="" loading="lazy" /> : <span className={`cafe-logo mono ${tone(c.name)}`} aria-hidden="true">{initials(c.name)}</span>}
                  <span className="cafe-txt">
                    <strong dir="auto">{c.name}</strong>
                    <small className="muted">{[cityLabel(c.city), c.instagram && `@${c.instagram}`].filter(Boolean).join(" · ") || (c.active ? L("أضف المدينة والانستقرام", "Add city and Instagram") : L("خرج من الورقة", "No longer in the sheet"))}</small>
                  </span>
                  <Icon name="chevron" size="sm" />
                </button>
                {isOpen && (
                  <div className="cafe-edit">
                    <div className="grid2">
                      <div className="field"><span>{L("المدينة", "City")}</span>
                        <Pick label={L("المدينة", "City")} value={c.city ?? ""} disabled={!canEdit} placeholder={L("اختر", "Choose")}
                          options={[...CITIES.map(([en, ar]) => ({ value: en, label: lang === "ar" ? ar : en })), ...(c.city && !CITIES.some(([en]) => en === c.city) ? [{ value: c.city, label: c.city }] : []), { value: "", label: L("بدون", "None") }]}
                          onChange={(v) => save(c, { city: v || null })} />
                      </div>
                      <form className="field" onSubmit={(e) => { e.preventDefault(); save(c, { instagram: String(new FormData(e.currentTarget).get("ig") ?? "") || null }); }}>
                        <span>{L("انستقرام", "Instagram")}</span>
                        <div className="cafe-ig">
                          <input className="input" name="ig" dir="ltr" defaultValue={c.instagram ? `@${c.instagram}` : ""} placeholder="@cafe" disabled={!canEdit} autoComplete="off" />
                          {canEdit && <button className="btn sm quiet" disabled={!!busy}>{busy === `s${c.id}` ? <span className="spin" /> : L("حفظ", "Save")}</button>}
                        </div>
                      </form>
                    </div>
                    {canEdit && (
                      <div className="cafe-logo-row">
                        <FileDrop accept="image/png,image/jpeg,image/webp" onFile={(f) => upload(c, f)} busy={busy === `u${c.id}`} busyText={L("جارٍ الرفع…", "Uploading…")}
                          title={L("ارفع الشعار", "Upload the logo")} hint={L("PNG أو JPG، مربع أفضل", "PNG or JPG, square works best")} />
                        <div className="cafe-acts">
                          {hasBundle && <button type="button" className="btn sm quiet" disabled={!!busy || !c.instagram} onClick={() => find(c)} title={c.instagram ? "" : L("أضف الانستقرام أولًا", "Add the Instagram username first")}>
                            {busy === `f${c.id}` ? <span className="spin" /> : <Icon name="instagram" size="sm" />}{L("صورة حسابه في انستقرام", "Use its Instagram picture")}</button>}
                          {c.instagram && <a className="btn sm quiet" href={`https://www.instagram.com/${c.instagram}/`} target="_blank" rel="noreferrer"><Icon name="link" size="sm" />{L("افتح حسابه", "Open profile")}</a>}
                          {c.logoMediaId && <button type="button" className="btn sm quiet" disabled={!!busy} onClick={() => save(c, { logoMediaId: null })}><Icon name="trash" size="sm" />{L("إزالة الشعار", "Remove logo")}</button>}
                        </div>
                      </div>
                    )}
                    <small className="muted">{L(`في القائمة منذ ${fmt(lang, c.firstSeen, { day: "numeric", month: "short", year: "numeric" })}`, `In the list since ${fmt(lang, c.firstSeen, { day: "numeric", month: "short", year: "numeric" })}`)}</small>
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
