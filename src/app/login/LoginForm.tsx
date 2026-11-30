"use client";
import { useState } from "react";
export default function LoginForm() {
  const [pin, setPin] = useState(""); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin }) });
    if (r.ok) location.href = "/"; else setErr(r.status === 429 ? "محاولات كثيرة، انتظر دقيقة" : "الرمز غير صحيح");
  }
  return (<form onSubmit={submit} className="login"><label htmlFor="pin">رمز الدخول</label>
    <input id="pin" inputMode="numeric" autoComplete="current-password" type="password" value={pin} onChange={(e) => setPin(e.target.value)} />
    <button type="submit">دخول</button>{err && <p role="alert">{err}</p>}</form>);
}
