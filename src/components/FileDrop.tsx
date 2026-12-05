"use client";
import { useState } from "react";
import { Icon } from "./Icon";

/** Drop a file here or press to pick one: our own box instead of the browser's "Choose File" button.
 *  Drops are kept to this box (they don't reach the composer's own drop area around it). */
export function FileDrop({ accept, onFile, title, hint, busy, busyText, disabled }: {
  accept: string; onFile: (f: File) => void; title: string; hint?: string; busy?: boolean; busyText?: string; disabled?: boolean;
}) {
  const [over, setOver] = useState(false);
  const [name, setName] = useState("");
  const ok = (f: File) => accept.split(",").some((a) => a.trim() === f.type || (a.trim().endsWith("/*") && f.type.startsWith(a.trim().slice(0, -1))));
  const take = (f?: File | null) => { if (!f || disabled || busy || !ok(f)) return; setName(f.name); onFile(f); };
  const off = disabled || busy;
  return (
    <label className={`drop sm${over ? " over" : ""}${name && !busy ? " has" : ""}${off ? " off" : ""}`}
      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); if (!over) setOver(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); take(e.dataTransfer.files?.[0]); }}>
      <input type="file" accept={accept} disabled={off} onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      <span className="drop-icon">{busy ? <span className="spin" /> : <Icon name={name ? "check" : "upload"} />}</span>
      <span className="drop-text">
        <b>{busy ? busyText ?? title : name || title}</b>
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}
