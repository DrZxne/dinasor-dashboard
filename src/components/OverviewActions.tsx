"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";

export function OverviewActions({ labels }: { labels: { refresh: string; report: string; err: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  async function go(action: "refresh" | "report") {
    setBusy(action); setErr("");
    const r = await fetch("/api/overview", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    if (!r.ok) setErr(((await r.json().catch(() => ({}))) as { message?: string }).message ?? labels.err);
    setBusy(""); router.refresh();
  }
  return (
    <div className="actions-bar">
      <button className="btn" disabled={!!busy} onClick={() => go("refresh")}><Icon name="refresh" size="sm" />{busy === "refresh" ? "…" : labels.refresh}</button>
      <button className="btn dark" disabled={!!busy} onClick={() => go("report")}>{busy === "report" ? "…" : labels.report}</button>
      {err && <span className="alert bad">{err}</span>}
    </div>
  );
}
