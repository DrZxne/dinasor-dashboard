"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { translator, fmtTime, type Lang } from "@/lib/i18n";

export type CalPost = { id: string; kind: string; status: string; caption: string; scheduledAt: string; version: number; day: string; targets: { platform: string; status: string }[] };
type Day = { day: string; dow: string; num: string };
const MOVABLE = ["draft", "approved", "scheduled", "missed"];

/** Week (default) or month grid. Drag a post onto another day to move it, keeping its time; the server refuses stale edits. */
export function CalendarBoard({ view, days, posts, today, month, lang, canEdit }: { view: "week" | "month"; days: Day[]; posts: CalPost[]; today: string; month: string; lang: Lang; canEdit: boolean }) {
  const t = translator(lang);
  const router = useRouter();
  const [over, setOver] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const byDay = (d: string) => posts.filter((p) => p.day === d);

  async function move(id: string, day: string) {
    const p = posts.find((x) => x.id === id);
    if (!p || p.day === day) return;
    const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(p.scheduledAt));
    const r = await fetch(`/api/posts/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ scheduledAt: `${day}T${hhmm}:00+03:00`, version: p.version }) });
    const j = await r.json().catch(() => ({}));
    setToast(r.ok ? t("saved") : r.status === 409 ? t("stale", { name: j.byName ?? "—" }) : j.message ?? t("err_generic"));
    setTimeout(() => setToast(""), 2600);
    router.refresh();
  }
  const dropProps = (day: string) => canEdit ? {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(day); },
    onDragLeave: () => setOver((o) => (o === day ? null : o)),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); if (id) move(id, day); },
  } : {};
  const card = (p: CalPost) => {
    const movable = canEdit && MOVABLE.includes(p.status);
    return (
      <Link key={p.id} href={`/posts/${p.id}`} className={`pcard st-${p.status}${drag === p.id ? " dragging" : ""}`} draggable={movable}
        onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); setDrag(p.id); }} onDragEnd={() => setDrag(null)}>
        <span className="p-top"><span className="num"><b>{fmtTime(lang, p.scheduledAt)}</b> <span className="kind">{t(`k_${p.kind}` as "k_post")}</span></span>
          <span className="pdots" aria-label={p.targets.map((x) => `${x.platform}: ${x.status}`).join(", ")}>{p.targets.map((x) => <i key={x.platform} className={x.status} />)}</span></span>
        <span className="p-cap">{p.caption || t(`s_${p.status}` as "s_draft")}</span>
      </Link>
    );
  };

  return (
    <>
      {view === "week" ? (
        <div className="week">
          {days.map((d) => (
            <section key={d.day} className={`day${d.day === today ? " today" : ""}${over === d.day ? " over" : ""}`} {...dropProps(d.day)} aria-label={`${d.dow} ${d.num}`}>
              <div className="day-head"><span>{d.dow}</span><b className="num">{d.num}</b></div>
              {byDay(d.day).map(card)}
            </section>
          ))}
        </div>
      ) : (
        <div className="month">
          {days.slice(0, 7).map((d) => <span key={d.dow} className="dow">{d.dow}</span>)}
          {days.map((d) => (
            <section key={d.day} className={`mday${d.day.slice(0, 7) !== month ? " out" : ""}${d.day === today ? " today" : ""}${over === d.day ? " over" : ""}`} {...dropProps(d.day)}>
              <b className="num">{d.num}</b>
              {byDay(d.day).slice(0, 3).map(card)}
              {byDay(d.day).length > 3 && <span className="muted num">+{byDay(d.day).length - 3}</span>}
            </section>
          ))}
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
