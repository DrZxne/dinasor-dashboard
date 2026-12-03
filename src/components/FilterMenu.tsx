"use client";
// Filter panel: a side list on wide screens, our own dropdown on phones and tablets (no sideways swiping).
import { useState } from "react";
import { Icon } from "./Icon";
import { useDismiss } from "./DatePicker";

export function FilterMenu({ label, summary, children }: { label: string; summary: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div className={`fmenu${open ? " open" : ""}`} ref={ref}>
      <button type="button" className="fmenu-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="filter" size="sm" /><b>{label}</b><span>{summary}</span><Icon name="chevron" size="sm" className="pick-chev" />
      </button>
      <div className="fmenu-panel" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>{children}</div>
    </div>
  );
}
