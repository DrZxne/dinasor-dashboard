"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";

export function PlanButton({ labels }: { labels: { make: string; making: string; err: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    setBusy(true); setErr("");
    const r = await fetch("/api/plan", { method: "POST" });
    if (!r.ok) setErr(((await r.json().catch(() => ({}))) as { message?: string }).message ?? labels.err);
    setBusy(false); router.refresh();
  }
  return (
    <div className="actions-bar">
      <button className="btn primary" onClick={go} disabled={busy}><Icon name="calendar" size="sm" />{busy ? labels.making : labels.make}</button>
      {err && <span className="alert bad">{err}</span>}
    </div>
  );
}
