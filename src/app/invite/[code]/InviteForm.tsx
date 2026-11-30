"use client";
import { useState } from "react";
export default function InviteForm({ code }: { code: string }) {
  const [pin, setPin] = useState(""); const [pin2, setPin2] = useState(""); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (!/^\d{4,8}$/.test(pin)) return setErr("الرمز من ٤ إلى ٨ أرقام");
    if (pin !== pin2) return setErr("الرمزان غير متطابقين");
    const r = await fetch(`/api/invite/${encodeURIComponent(code)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin }) });
    if (r.ok) location.href = "/"; else setErr(r.status === 429 ? "محاولات كثيرة، انتظر دقيقة" : "الرابط غير صالح أو انتهى، اطلب رابطًا جديدًا من المسؤول");
  }
  return (<form onSubmit={submit} className="login"><h1>أهلًا بك في لوحة ديناصور</h1>
    <label htmlFor="pin">اختر رمز دخول (٤–٨ أرقام)</label>
    <input id="pin" inputMode="numeric" autoComplete="new-password" type="password" value={pin} onChange={(e) => setPin(e.target.value)} />
    <label htmlFor="pin2">أعد كتابة الرمز</label>
    <input id="pin2" inputMode="numeric" autoComplete="new-password" type="password" value={pin2} onChange={(e) => setPin2(e.target.value)} />
    <button type="submit">ابدأ</button>{err && <p role="alert">{err}</p>}</form>);
}
