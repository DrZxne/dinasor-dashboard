"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { translator, fmt, type Lang } from "@/lib/i18n";
import type { Fact } from "@/lib/facts";

const TYPE: Record<string, [string, string]> = {
  cafe_added: ["مقهى جديد", "New café"], cafe_removed: ["مقهى خرج", "Café left"], promo: ["عرض", "Promo"], price_change: ["سعر (داخلي)", "Price (internal)"], faq: ["معلومة", "Info"], other: ["أخرى", "Other"],
};

export function FactsLog({ facts, lang, canEdit }: { facts: (Fact & { expired: boolean })[]; lang: Lang; canEdit: boolean }) {
  const t = translator(lang);
  const router = useRouter();
  const [line, setLine] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await fetch("/api/facts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ line }) });
    if (r.ok) setLine(""); else setErr(((await r.json().catch(() => ({}))) as { message?: string }).message ?? t("err_generic"));
    setBusy(false); router.refresh();
  }
  async function archive(id: number) { await fetch(`/api/facts?id=${id}`, { method: "DELETE" }); router.refresh(); }
  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      {canEdit && (
        <form className="panel actions-bar" onSubmit={add}>
          <input className="input" style={{ flex: 1, minWidth: 220 }} value={line} onChange={(e) => setLine(e.target.value)} placeholder={t("facts_ph")} dir="auto" />
          <button className="btn primary" disabled={busy || !line.trim()}><Icon name="plus" size="sm" />{busy ? "…" : t("facts_add")}</button>
          {err && <p className="alert bad" style={{ width: "100%" }}>{err}</p>}
        </form>
      )}
      <section className="panel">
        <div className="rows">
          {facts.length === 0 && <p className="muted">—</p>}
          {facts.map((f) => (
            <div key={f.id} className="row" style={{ opacity: f.expired || (f as unknown as { archived?: number }).archived ? 0.55 : 1 }}>
              <div>
                <span className="chips" style={{ marginBottom: 4 }}>
                  <span className="chip">{(TYPE[f.type ?? "other"] ?? TYPE.other)[lang === "ar" ? 0 : 1]}</span>
                  {f.cafe && <span className="chip">{f.cafe}{f.city ? ` · ${f.city}` : ""}</span>}
                  {(f.startDate || f.endDate) && <span className="chip num">{f.startDate ?? "…"} → {f.endDate ?? "…"}</span>}
                  {f.expired && <span className="chip failed">{t("facts_expired")}</span>}
                </span>
                <p dir="auto">{f.summary ?? f.line}</p>
                <p className="muted num" style={{ fontSize: ".78rem" }}>{fmt(lang, f.at, { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
              {canEdit && <div className="r-act"><button className="btn sm quiet" onClick={() => archive(f.id)}>{t("facts_archive")}</button></div>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
