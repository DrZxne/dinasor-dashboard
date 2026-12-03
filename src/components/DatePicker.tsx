"use client";
// Our own date, time and range pickers (replacing the browser's default pop-ups). Gregorian, Latin digits,
// weeks start on Sunday, RTL-aware. Values are plain strings: "YYYY-MM-DD" and "HH:MM".
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import type { Lang } from "@/lib/i18n";
import { fmtDay } from "@/lib/range";

const loc = (lang: Lang) => (lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB");
const at = (d: string) => new Date(`${d}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: string, n: number) => { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
const todayStr = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const shift = (month: string, n: number) => { const x = at(`${month}-01`); x.setUTCMonth(x.getUTCMonth() + n); return iso(x).slice(0, 7); };

/** Closes a pop-up on outside click or Escape. */
export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open, close]);
  return ref;
}

function MonthGrid({ lang, month, setMonth, pick, cls, min, max }: {
  lang: Lang; month: string; setMonth: (m: string) => void; pick: (d: string) => void; cls: (d: string) => string; min?: string; max?: string;
}) {
  const first = at(`${month}-01`);
  const start = addDays(`${month}-01`, -first.getUTCDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = days[35].slice(0, 7) === month ? 6 : 5;
  const dows = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(loc(lang), { weekday: "narrow", timeZone: "UTC" }).format(at(addDays(start, i))));
  const today = todayStr();
  return (
    <div className="dp-cal">
      <div className="dp-head">
        <button type="button" className="dp-nav" onClick={() => setMonth(shift(month, -1))} aria-label={lang === "ar" ? "الشهر السابق" : "Previous month"}><Icon name="chevron" size="sm" className="back" /></button>
        <b>{new Intl.DateTimeFormat(loc(lang), { month: "long", year: "numeric", timeZone: "UTC" }).format(first)}</b>
        <button type="button" className="dp-nav" onClick={() => setMonth(shift(month, 1))} aria-label={lang === "ar" ? "الشهر التالي" : "Next month"}><Icon name="chevron" size="sm" className="flip" /></button>
      </div>
      <div className="dp-grid" role="grid">
        {dows.map((d, i) => <span key={i} className="dp-dow" aria-hidden="true">{d}</span>)}
        {days.slice(0, weeks * 7).map((d) => {
          const off = (min && d < min) || (max && d > max);
          return (
            <button type="button" key={d} disabled={!!off} onClick={() => pick(d)}
              className={`dp-day${d.slice(0, 7) !== month ? " out" : ""}${d === today ? " today" : ""} ${cls(d)}`}
              aria-label={fmtDay(lang, d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}>
              <span className="num">{Number(d.slice(8))}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** A date field with our calendar pop-up. */
export function DatePicker({ value, onChange, lang, min, max, clearable, placeholder, align = "start", id }: {
  value: string; onChange: (v: string) => void; lang: Lang; min?: string; max?: string; clearable?: boolean; placeholder?: string; align?: "start" | "end"; id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState((value || todayStr()).slice(0, 7));
  const ref = useDismiss(open, () => setOpen(false));
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  return (
    <div className="dp" ref={ref}>
      <button type="button" id={id} className={`input dp-btn${value ? "" : " empty"}`} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => { setMonth((value || todayStr()).slice(0, 7)); setOpen((v) => !v); }}>
        <Icon name="calendar" size="sm" /><span className="num">{value ? fmtDay(lang, value) : placeholder ?? L("اختر يومًا", "Pick a day")}</span>
      </button>
      {open && (
        <div className={`dp-pop ${align}`} role="dialog" aria-label={L("اختر يومًا", "Pick a day")}>
          <MonthGrid lang={lang} month={month} setMonth={setMonth} min={min} max={max} cls={(d) => (d === value ? "sel" : "")} pick={(d) => { onChange(d); setOpen(false); }} />
          <div className="dp-foot">
            <button type="button" className="chip ghost" onClick={() => { onChange(todayStr()); setOpen(false); }}>{L("اليوم", "Today")}</button>
            <button type="button" className="chip ghost" onClick={() => { onChange(addDays(todayStr(), 1)); setOpen(false); }}>{L("غدًا", "Tomorrow")}</button>
            {clearable && value && <button type="button" className="chip ghost" onClick={() => { onChange(""); setOpen(false); }}>{L("بدون تاريخ", "No date")}</button>}
          </div>
        </div>
      )}
    </div>
  );
}

const fmtTime = (lang: Lang, t: string) => {
  if (lang === "en") return t;
  const [h, m] = t.split(":").map(Number);
  return `${(h % 12) || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "ص" : "م"}`;
};

/** A time field with a 15-minute list (24-hour in English, ص/م in Arabic). */
export function TimePicker({ value, onChange, lang, id }: { value: string; onChange: (v: string) => void; lang: Lang; id?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const list = useRef<HTMLDivElement>(null);
  const times = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
  if (value && !times.includes(value)) times.push(value), times.sort();
  useEffect(() => { if (open) list.current?.querySelector(".sel")?.scrollIntoView({ block: "center" }); }, [open]);
  return (
    <div className="dp" ref={ref}>
      <button type="button" id={id} className="input dp-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="clock" size="sm" /><span className="num">{value ? fmtTime(lang, value) : "—"}</span>
      </button>
      {open && (
        <div className="dp-pop tp" role="listbox" ref={list}>
          {times.map((x) => (
            <button type="button" role="option" aria-selected={x === value} key={x} className={`tp-opt num${x === value ? " sel" : ""}${x.endsWith(":00") ? " hour" : ""}`}
              onClick={() => { onChange(x); setOpen(false); }}>{fmtTime(lang, x)}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Custom" period for reports: pick a start and an end day, then Apply (navigates with ?p=custom&from&to). */
export function RangePicker({ lang, base, from, to, active }: { lang: Lang; base: string; from?: string; to?: string; active: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [a, setA] = useState(from ?? "");
  const [b, setB] = useState(to ?? "");
  // Early in a month most days are still ahead (and disabled), so open on the previous month.
  const [month, setMonth] = useState(to ? to.slice(0, 7) : Number(todayStr().slice(8)) <= 7 ? shift(todayStr().slice(0, 7), -1) : todayStr().slice(0, 7));
  const ref = useDismiss(open, () => setOpen(false));
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const today = todayStr();
  const lo = a && b ? (a < b ? a : b) : a, hi = a && b ? (a < b ? b : a) : "";
  const short = (d: string) => fmtDay(lang, d, { day: "numeric", month: "short" });
  const pick = (d: string) => { if (!a || (a && b)) { setA(d); setB(""); } else setB(d); };
  const apply = () => {
    if (!lo) return;
    const sep = base.includes("?") ? "&" : "?";
    router.push(`${base}${sep}p=custom&from=${lo}&to=${hi || lo}`, { scroll: false });
    setOpen(false);
  };
  const quick = (n: number) => { setA(addDays(today, -n + 1)); setB(today); };
  const monthStart = (n: number) => { const m = shift(today.slice(0, 7), n); setA(`${m}-01`); setB(n === 0 ? today : addDays(`${shift(m, 1)}-01`, -1)); };
  return (
    <div className="dp" ref={ref}>
      <button type="button" className={`rp-btn${active ? " on" : ""}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Icon name="calendar" size="sm" /><span className="num">{active && from && to ? (from === to ? short(from) : `${short(from)} – ${short(to)}`) : L("فترة مخصصة", "Custom")}</span>
      </button>
      {open && (
        <div className="dp-pop end rp" role="dialog" aria-label={L("اختر الفترة", "Pick a period")}>
          <div className="rp-quick">
            <button type="button" className="chip ghost" onClick={() => monthStart(0)}>{L("هذا الشهر", "This month")}</button>
            <button type="button" className="chip ghost" onClick={() => monthStart(-1)}>{L("الشهر الماضي", "Last month")}</button>
            <button type="button" className="chip ghost" onClick={() => quick(14)}>{L("آخر ١٤ يومًا", "Last 14 days")}</button>
          </div>
          <MonthGrid lang={lang} month={month} setMonth={setMonth} max={today} pick={pick}
            cls={(d) => [d === lo || d === hi ? "sel" : "", lo && hi && d > lo && d < hi ? "in" : "", d === lo && hi ? "lo" : "", d === hi ? "hi" : ""].join(" ")} />
          <div className="rp-foot">
            <span className="muted small num">{lo ? (hi ? `${short(lo)} – ${short(hi)}` : `${short(lo)} – …`) : L("اختر يوم البداية", "Pick the first day")}</span>
            <button type="button" className="btn primary sm" disabled={!lo} onClick={apply}>{L("عرض", "Apply")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
