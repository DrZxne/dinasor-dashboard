"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { translator, fmtTime, type Lang } from "@/lib/i18n";

export type CalThumb = { id: string; video: boolean } | null;
export type CalPost = { id: string; kind: string; status: string; caption: string; scheduledAt: string; version: number; day: string; targets: { platform: string; status: string }[]; thumb?: CalThumb };
type Day = { day: string; dow: string; num: string; long: string };
type Props = { view: "week" | "month"; days: Day[]; posts: CalPost[]; today: string; month: string; selected: string; anchor: string; net?: string; lang: Lang; canEdit: boolean };

const HOUR = 58;                    // px per hour, matches --hour
const MOVABLE = ["draft", "approved", "scheduled", "missed"];
const PL: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", x: "X", snapchat: "Snapchat" };
const riyadhMinutes = (iso: string) => { const d = new Date(iso); return ((d.getUTCHours() + 3) % 24) * 60 + d.getUTCMinutes(); };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** A small picture of the post's first photo or video (first frame). Empty tinted box when it has no media yet. */
export function PostThumb({ thumb }: { thumb?: CalThumb }) {
  if (!thumb) return <span className="pthumb none" aria-hidden="true" />;
  return thumb.video
    ? <video className="pthumb" src={`/media/${thumb.id}#t=0.5`} preload="metadata" muted playsInline draggable={false} tabIndex={-1} aria-hidden="true" />
    : <img className="pthumb" src={`/media/${thumb.id}`} alt="" loading="lazy" decoding="async" draggable={false} />;
}

/** Side-by-side lanes for posts that would overlap (a post block covers ~45 min). */
function lanes(list: CalPost[]) {
  const sorted = [...list].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  const ends: number[] = [];
  const placed = sorted.map((p) => {
    const start = riyadhMinutes(p.scheduledAt);
    let lane = ends.findIndex((e) => e <= start);
    if (lane === -1) { lane = ends.length; ends.push(0); }
    ends[lane] = start + 50;
    return { p, start, lane };
  });
  return { placed, count: Math.max(1, ends.length) };
}

export function CalendarBoard({ view, days, posts, today, month, selected, anchor, net, lang, canEdit }: Props) {
  const t = translator(lang);
  const router = useRouter();
  const body = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<{ day: string; min?: number } | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [nowMin, setNowMin] = useState<number | null>(null);
  const byDay = (d: string) => posts.filter((p) => p.day === d).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  useEffect(() => {
    const tick = () => setNowMin(riyadhMinutes(new Date().toISOString()));
    tick(); const h = setInterval(tick, 60_000); return () => clearInterval(h);
  }, []);
  useEffect(() => { // open the week grid around the morning, or around now
    if (body.current) body.current.scrollTop = Math.max(0, ((nowMin ?? 480) / 60 - 2) * HOUR);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, anchor]);

  async function move(id: string, day: string, minutes?: number) {
    const p = posts.find((x) => x.id === id);
    if (!p) return;
    const m = minutes ?? riyadhMinutes(p.scheduledAt);
    if (p.day === day && m === riyadhMinutes(p.scheduledAt)) return;
    const r = await fetch(`/api/posts/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ scheduledAt: `${day}T${hhmm(m)}:00+03:00`, version: p.version }) });
    const j = await r.json().catch(() => ({}));
    setToast(r.ok ? `${t("saved")} · ${hhmm(m)}` : r.status === 409 ? t("stale", { name: j.byName ?? "—" }) : j.message ?? t("err_generic"));
    setTimeout(() => setToast(""), 2600);
    router.refresh();
  }
  const minutesAt = (e: React.DragEvent | React.MouseEvent, el: HTMLElement) => {
    const y = e.clientY - el.getBoundingClientRect().top;
    return Math.min(23 * 60 + 45, Math.max(0, Math.round((y / HOUR) * 60 / 15) * 15));
  };
  const dragProps = (p: CalPost) => {
    const movable = canEdit && MOVABLE.includes(p.status);
    return {
      draggable: movable,
      onDragStart: (e: React.DragEvent) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; setDrag(p.id); },
      onDragEnd: () => { setDrag(null); setOver(null); },
    };
  };
  const label = (p: CalPost) => `${t(`k_${p.kind}` as "k_post")} · ${p.targets.map((x) => PL[x.platform]).join("، ")}`;

  /* ---------- Week: time grid (desktop) + day strip and agenda (phone) ---------- */
  if (view === "week") {
    const agenda = byDay(selected);
    return (
      <>
        <div className="wk">
          <div className="wk-head">
            <div />
            {days.map((d) => (
              <div key={d.day} className={d.day === today ? "today" : undefined}>
                <span className="dow">{d.dow}</span><span className="dnum num">{d.num}</span>
                <span className="cnt num">{byDay(d.day).length ? `${byDay(d.day).length}` : ""}</span>
              </div>
            ))}
          </div>
          <div className="wk-body" ref={body}>
            <div className="wk-hours">{Array.from({ length: 24 }, (_, h) => <span key={h} className="num">{hhmm(h * 60)}</span>)}</div>
            {days.map((d, i) => {
              const { placed, count } = lanes(byDay(d.day));
              const isOver = over?.day === d.day;
              return (
                <div key={d.day} className={`wk-col${i === 5 || i === 6 ? " weekend" : ""}${isOver ? " over" : ""}`} style={{ height: 24 * HOUR }}
                  onDragOver={canEdit ? (e) => { e.preventDefault(); setOver({ day: d.day, min: minutesAt(e, e.currentTarget) }); } : undefined}
                  onDragLeave={canEdit ? (e) => { if (e.currentTarget === e.target) setOver(null); } : undefined}
                  onDrop={canEdit ? (e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); const m = minutesAt(e, e.currentTarget); setOver(null); if (id) move(id, d.day, m); } : undefined}
                  onClick={canEdit ? (e) => { if (e.target === e.currentTarget) { const m = Math.floor(minutesAt(e, e.currentTarget) / 30) * 30; router.push(`/compose?d=${d.day}&t=${hhmm(m)}`); } } : undefined}
                  title={canEdit ? t("nav_compose") : undefined}>
                  {d.day === today && nowMin !== null && <div className="wk-now" style={{ top: (nowMin / 60) * HOUR }} />}
                  {isOver && over?.min !== undefined && drag && (
                    <div className="ev" style={{ top: (over.min / 60) * HOUR, insetInlineStart: 4, insetInlineEnd: 4, opacity: .9, borderStyle: "dashed", pointerEvents: "none" }}><b className="num">{hhmm(over.min)}</b></div>
                  )}
                  {placed.map(({ p, start, lane }) => (
                    <Link key={p.id} href={`/posts/${p.id}`} className={`ev k-${p.kind} st-${p.status}${count === 1 ? " has-th" : ""}${drag === p.id ? " dragging" : ""}`} {...dragProps(p)} title={`${fmtTime(lang, p.scheduledAt)} · ${label(p)}${p.caption ? `\n${p.caption}` : ""}`}
                      style={{ top: (start / 60) * HOUR + 1, height: HOUR * 0.82, insetInlineStart: `calc(${(lane / count) * 100}% + 3px)`, width: `calc(${100 / count}% - 6px)` }}>
                      {count === 1 && <PostThumb thumb={p.thumb} />}
                      <b className="num">{fmtTime(lang, p.scheduledAt)} · {t(`k_${p.kind}` as "k_post")}</b>
                      <span className="ev-cap">{p.caption || t(`s_${p.status}` as "s_draft")}</span>
                      <span className="pdots">{p.targets.map((x) => <i key={x.platform} className={x.status} />)}</span>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
        <div className="legend">
          <span className="k-story"><i />{t("k_story")}</span><span className="k-post"><i />{t("k_post")}</span><span className="k-reel"><i />{t("k_reel")} / {t("k_video")}</span>
          <span><i className="draft" />{t("s_draft")}</span>
        </div>

        <div className="strip">
          {days.map((d) => (
            <Link key={d.day} href={`/calendar?view=week&d=${anchor}&day=${d.day}${net ? `&net=${net}` : ""}`} scroll={false} className={d.day === today ? "today" : undefined} aria-current={d.day === selected ? "page" : undefined}>
              <span className="dow">{d.dow}</span><span className="dnum num">{d.num}</span>
              <span className="mdots">{byDay(d.day).slice(0, 3).map((p) => <i key={p.id} className={`k-${p.kind}`} style={{ background: "var(--k)" }} />)}</span>
            </Link>
          ))}
        </div>
        <div className="agenda">
          <div className="section-title"><h2>{days.find((d) => d.day === selected)?.long}</h2>
            {canEdit && <Link className="btn sm" href={`/compose?d=${selected}`}><Icon name="plus" size="sm" />{t("nav_compose")}</Link>}</div>
          {agenda.length === 0 && <p className="empty-line">{t("nothing_today")}</p>}
          {agenda.map((p) => (
            <Link key={p.id} href={`/posts/${p.id}`} className="slot has-th">
              <time className="num">{fmtTime(lang, p.scheduledAt)}</time>
              <span>
                <span className="kind">{t(`k_${p.kind}` as "k_post")} · {t(`s_${p.status}` as "s_draft")}</span>
                {p.caption ? <p className="s-cap">{p.caption}</p> : <span style={{ display: "block", height: 6 }} />}
                <span className="chips">{p.targets.map((x) => <span key={x.platform} className={`chip ${x.status}`}><span className="dot" />{PL[x.platform]}</span>)}</span>
              </span>
              <PostThumb thumb={p.thumb} />
            </Link>
          ))}
        </div>
        {toast && <div className="toast" role="status">{toast}</div>}
      </>
    );
  }

  /* ---------- Month ---------- */
  return (
    <>
      <div className="mo">
        <div className="mo-grid">
          {days.slice(0, 7).map((d) => <span key={d.dow} className="mo-dow">{d.dow}</span>)}
          {days.map((d) => {
            const list = byDay(d.day);
            return (
              <div key={d.day} className={`mday${d.day.slice(0, 7) !== month ? " out" : ""}${d.day === today ? " today" : ""}${over?.day === d.day ? " over" : ""}`}
                onDragOver={canEdit ? (e) => { e.preventDefault(); setOver({ day: d.day }); } : undefined}
                onDragLeave={canEdit ? () => setOver((o) => (o?.day === d.day ? null : o)) : undefined}
                onDrop={canEdit ? (e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); if (id) move(id, d.day); } : undefined}
                onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains("mnum")) router.push(`/calendar?view=week&d=${d.day}&day=${d.day}${net ? `&net=${net}` : ""}`); }}
                style={{ cursor: "pointer" }}>
                <span className="mnum num">{d.num}</span>
                {list.slice(0, 3).map((p) => (
                  <Link key={p.id} href={`/posts/${p.id}`} className={`mpill k-${p.kind} st-${p.status}`} {...dragProps(p)} title={`${label(p)}${p.caption ? `
${p.caption}` : ""}`}>
                    <PostThumb thumb={p.thumb} />
                    <span className="mp-t"><b className="num">{fmtTime(lang, p.scheduledAt)}</b><span>{t(`k_${p.kind}` as "k_post")}</span></span>
                  </Link>
                ))}
                {list.length > 3 && <span className="mmore num">+{list.length - 3}</span>}
                <span className="mdots">{list.slice(0, 4).map((p) => <i key={p.id} className={`k-${p.kind}`} style={{ background: "var(--k)" }} />)}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="legend">
        <span className="k-story"><i />{t("k_story")}</span><span className="k-post"><i />{t("k_post")}</span><span className="k-reel"><i />{t("k_reel")} / {t("k_video")}</span>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
