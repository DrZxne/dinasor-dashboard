"use client";
import { useMemo, useRef, useState } from "react";

export type LSeries = { key: string; label: string; values: number[]; className: string };
const W = 760, H = 260, PL = 48, PR = 16, PT = 14, PB = 30;
const nf = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const n = (v: number) => (Math.abs(v) >= 10_000 ? compact.format(v) : nf.format(Math.round(v)));

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v)); const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/** Line chart with a crosshair tooltip. `labels` are pre-formatted x labels (one per point). `zero` starts the y axis at 0. */
export function LineChart({ labels, series, zero = true, empty }: { labels: string[]; series: LSeries[]; zero?: boolean; empty: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const finite = series.flatMap((s) => s.values.filter((v) => Number.isFinite(v)));
  const { lo, hi, ticks } = useMemo(() => {
    if (!finite.length) return { lo: 0, hi: 1, ticks: [0, 1] };
    let lo = zero ? 0 : Math.min(...finite), hi = Math.max(...finite);
    if (!zero) { const pad = (hi - lo) * 0.15 || Math.max(1, hi * 0.02); lo = Math.max(0, lo - pad); hi = hi + pad; }
    const step = niceMax((hi - lo) / 4) || 1;
    lo = Math.floor(lo / step) * step; hi = Math.max(lo + step, Math.ceil(hi / step) * step);
    const ticks: number[] = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v);
    return { lo, hi, ticks };
  }, [finite.join(","), zero]); // eslint-disable-line react-hooks/exhaustive-deps
  const cnt = labels.length;
  const x = (i: number) => PL + (cnt <= 1 ? (W - PL - PR) / 2 : (i * (W - PL - PR)) / (cnt - 1));
  const y = (v: number) => PT + (1 - (v - lo) / (hi - lo || 1)) * (H - PT - PB);
  const path = (vals: number[]) => {
    let d = "", pen = false;
    vals.forEach((v, i) => { if (!Number.isFinite(v)) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    return d;
  };
  const every = Math.max(1, Math.ceil(cnt / 7));
  function move(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(cnt - 1, Math.round(((px - PL) / (W - PL - PR)) * (cnt - 1)))));
  }
  if (!finite.length || finite.every((v) => v === 0) && zero) return <p className="empty-line">{empty}</p>;
  const tipLeft = hover === null ? 0 : (x(hover) / W) * 100;
  return (
    <div className="lchart" dir="ltr">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.label).join(", ")} onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}><line className="grid" x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} /><text className="tick" x={PL - 8} y={y(t) + 4} textAnchor="end">{n(t)}</text></g>
        ))}
        {labels.map((l, i) => (i % every === 0 || i === cnt - 1) && (cnt - 1 - i >= every / 2 || i === cnt - 1) ? <text key={i} className="tick" x={x(i)} y={H - 8} textAnchor="middle">{l}</text> : null)}
        {series.map((s) => <path key={s.key} className={`ln ${s.className}`} d={path(s.values)} />)}
        {series.map((s) => cnt <= 31 && s.values.map((v, i) => Number.isFinite(v) && <circle key={`${s.key}${i}`} className={`pt ${s.className}`} cx={x(i)} cy={y(v)} r={hover === i ? 4.5 : 0} />))}
        {hover !== null && <line className="cross" x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} />}
        {hover !== null && series.map((s) => Number.isFinite(s.values[hover]) && <circle key={s.key} className={`pt on ${s.className}`} cx={x(hover)} cy={y(s.values[hover])} r={4.5} />)}
      </svg>
      {hover !== null && (
        <div className="ltip" style={{ left: `${tipLeft}%`, transform: `translateX(${tipLeft > 60 ? "-105%" : "8px"})` }}>
          <b>{labels[hover]}</b>
          {series.map((s) => <span key={s.key} className={s.className}><i />{s.label}<b className="num">{Number.isFinite(s.values[hover]) ? nf.format(s.values[hover]) : "—"}</b></span>)}
        </div>
      )}
      {series.length > 1 && <div className="legend">{series.map((s) => <span key={s.key} className={s.className}><i />{s.label}</span>)}</div>}
    </div>
  );
}
