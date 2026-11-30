"use client";
import { useState } from "react";

type L = { pin: string; again: string; start: string; rule: string; mismatch: string; bad: string; slow: string };
export default function InviteForm({ code, labels }: { code: string; labels: L }) {
  const [pin, setPin] = useState(""); const [pin2, setPin2] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!/^\d{4,8}$/.test(pin)) return setErr(labels.rule);
    if (pin !== pin2) return setErr(labels.mismatch);
    setBusy(true);
    const r = await fetch(`/api/invite/${encodeURIComponent(code)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin }) });
    if (r.ok) { location.href = "/"; return; }
    setBusy(false); setErr(r.status === 429 ? labels.slow : labels.bad);
  }
  return (
    <form onSubmit={submit}>
      <label className="field"><span>{labels.pin}</span>
        <input className="input pin-input" inputMode="numeric" autoComplete="new-password" type="password" value={pin} onChange={(e) => setPin(e.target.value)} maxLength={8} autoFocus />
      </label>
      <label className="field"><span>{labels.again}</span>
        <input className="input pin-input" inputMode="numeric" autoComplete="new-password" type="password" value={pin2} onChange={(e) => setPin2(e.target.value)} maxLength={8} />
      </label>
      {err && <p className="alert bad" role="alert">{err}</p>}
      <button className="btn primary" type="submit" disabled={busy}>{labels.start}</button>
    </form>
  );
}
