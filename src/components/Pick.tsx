"use client";
// Our own dropdown, in place of the browser's <select> (owner's rule: no default controls).
// Keyboard: Enter/Space/ArrowDown opens, arrows move, Enter picks, Escape closes.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { useDismiss } from "./DatePicker";

export type PickOption = { value: string; label: string; hint?: string };

export function Pick({ value, options, onChange, label, placeholder, size = "md", disabled, align, up, icon, className }: {
  value: string; options: PickOption[]; onChange: (v: string) => void; label: string; placeholder?: string;
  size?: "md" | "sm"; disabled?: boolean; align?: "start" | "end"; /** open upwards (near the bottom of a panel) */ up?: boolean; icon?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const ref = useDismiss(open, () => setOpen(false));
  const list = useRef<HTMLUListElement>(null);
  const cur = options.find((o) => o.value === value);
  useEffect(() => {
    if (!open) return;
    const i = Math.max(0, options.findIndex((o) => o.value === value));
    setHi(i);
    list.current?.children[i]?.scrollIntoView({ block: "nearest" });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (v: string) => { setOpen(false); if (v !== value) onChange(v); };
  function key(e: React.KeyboardEvent) {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); setOpen(true); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = (hi + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
      setHi(n); list.current?.children[n]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (options[hi]) choose(options[hi].value); }
    else if (e.key === "Tab") setOpen(false);
  }
  return (
    <div className={`pick ${size}${className ? ` ${className}` : ""}`} ref={ref}>
      <button type="button" className={`pick-btn${cur ? "" : " empty"}`} aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        disabled={disabled} onClick={() => setOpen((o) => !o)} onKeyDown={key}>
        {icon && <Icon name={icon} size="sm" />}
        <span>{cur?.label ?? placeholder ?? "—"}</span>
        <Icon name="chevron" size="sm" className="pick-chev" />
      </button>
      {open && (
        <ul ref={list} className={`pick-pop${align === "end" ? " end" : ""}${up ? " up" : ""}`} role="listbox" aria-label={label}>
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} className={i === hi ? "hi" : undefined}
              onPointerEnter={() => setHi(i)} onClick={() => choose(o.value)}>
              <span>{o.label}{o.hint && <small>{o.hint}</small>}</span>
              {o.value === value && <Icon name="check" size="sm" />}
            </li>
          ))}
          {options.length === 0 && <li className="none" aria-disabled="true">—</li>}
        </ul>
      )}
    </div>
  );
}

/** A Pick whose options are pages (sort orders, filters in the URL). */
export function NavPick({ items, label, icon, size = "sm", align }: { items: { label: string; href: string; active: boolean }[]; label: string; icon?: string; size?: "md" | "sm"; align?: "start" | "end" }) {
  const router = useRouter();
  const cur = items.find((i) => i.active)?.href ?? "";
  return <Pick size={size} icon={icon} align={align} label={label} value={cur} onChange={(href) => router.push(href, { scroll: false })} options={items.map((i) => ({ value: i.href, label: i.label }))} />;
}
