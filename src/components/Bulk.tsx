"use client";
// Pick several things and act on them together (Home queue, tasks). Our own checkbox and action bar, no browser controls.
import { useCallback, useState } from "react";
import { Icon } from "./Icon";

export function useSelection<K extends string | number>() {
  const [on, setOn] = useState(false);
  const [picked, setPicked] = useState<Set<K>>(new Set());
  const toggle = useCallback((k: K) => setPicked((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; }), []);
  const start = useCallback(() => { setPicked(new Set()); setOn(true); }, []);
  const stop = useCallback(() => { setPicked(new Set()); setOn(false); }, []);
  const setAll = useCallback((keys: K[]) => setPicked((s) => (keys.every((k) => s.has(k)) ? new Set() : new Set(keys))), []);
  const only = useCallback((keys: K[]) => setPicked(new Set(keys)), []);
  return { on, picked, toggle, start, stop, setAll, only };
}

export function SelectBox({ on, onToggle, label, disabled }: { on: boolean; onToggle: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={label} disabled={disabled} className={`selbox${on ? " on" : ""}`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggle(); }}>
      <Icon name="check" size="sm" />
    </button>
  );
}

/** Floats at the bottom while selecting: how many are picked, select all, the actions, close. */
export function BulkBar({ count, allPicked, lang, onAll, onClose, msg, children }: {
  count: number; allPicked: boolean; lang: "ar" | "en"; onAll: () => void; onClose: () => void; msg?: string; children: React.ReactNode;
}) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  return (
    <div className="bulkbar" role="toolbar" aria-label={L("إجراءات جماعية", "Bulk actions")}>
      {msg && <p className="bulk-msg" role="status" dir="auto">{msg}</p>}
      <div className="bulk-row">
        <button type="button" className="icon-btn" onClick={onClose} aria-label={L("إلغاء التحديد", "Stop selecting")}><Icon name="close" size="sm" /></button>
        <b className="num">{count ? L(`${count} محدد`, `${count} selected`) : L("حدد العناصر", "Pick items")}</b>
        <button type="button" className="btn quiet sm" onClick={onAll}>{allPicked ? L("إلغاء الكل", "Clear") : L("تحديد الكل", "Select all")}</button>
        <span className="bulk-act">{children}</span>
      </div>
    </div>
  );
}
