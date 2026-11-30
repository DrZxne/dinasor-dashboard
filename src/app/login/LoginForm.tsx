"use client";
import { useState } from "react";

type L = { name: string; pin: string; signIn: string; wrong: string; slow: string };
export default function LoginForm({ labels }: { labels: L }) {
  const [name, setName] = useState(""); const [pin, setPin] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, pin }) });
    if (r.ok) { location.href = "/"; return; }
    setBusy(false); setErr(r.status === 429 ? labels.slow : labels.wrong);
  }
  return (
    <form onSubmit={submit}>
      <label className="field"><span>{labels.name}</span>
        <input className="input" autoComplete="username" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
      </label>
      <label className="field"><span>{labels.pin}</span>
        <input className="input pin-input" inputMode="numeric" autoComplete="current-password" type="password" value={pin} onChange={(e) => setPin(e.target.value)} required minLength={4} maxLength={8} />
      </label>
      {err && <p className="alert bad" role="alert">{err}</p>}
      <button className="btn primary" type="submit" disabled={busy}>{labels.signIn}</button>
    </form>
  );
}
