"use client";
import { useState } from "react";

export type RingSeg = { key: string; label: string; value: number; className: string };

const R = 100, W = 26;                           // radius and ring thickness in viewBox units
const GAP = 2;                                   // surface gap between segments (viewBox units)

function arc(a0: number, a1: number) {
  const ro = R, ri = R - W;
  const p = (r: number, a: number) => [r * Math.cos(a - Math.PI / 2), r * Math.sin(a - Math.PI / 2)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(ro, a0), [x1, y1] = p(ro, a1), [x2, y2] = p(ri, a1), [x3, y3] = p(ri, a0);
  return `M${x0} ${y0} A${ro} ${ro} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${ri} ${ri} 0 ${large} 0 ${x3} ${y3}Z`;
}

/** Donut with the total in the middle; hover a segment for its value and share. Clockwise in LTR, counter-clockwise in RTL. */
const nf = new Intl.NumberFormat("en");
const fmt = (n: number) => nf.format(n);

export function Ring({ segs, total, totalLabel, centerLabel, change, rtl }: { segs: RingSeg[]; total: number; totalLabel: string; centerLabel: string; change?: { text: string; up: boolean } | null; rtl: boolean }) {
  const [tip, setTip] = useState<{ x: number; y: number; s: RingSeg } | null>(null);
  const sum = segs.reduce((n, s) => n + s.value, 0);
  let a = 0;
  const gapA = GAP / R;
  const paths = sum > 0 ? segs.filter((s) => s.value > 0).map((s) => {
    const span = (s.value / sum) * Math.PI * 2;
    const single = span >= Math.PI * 2 - 1e-6;
    const d = single ? null : arc(a + gapA / 2, a + span - gapA / 2);
    const out = { s, d, single };
    a += span;
    return out;
  }) : [];
  return (
    <div className={`ring${tip ? " hovering" : ""}`}>
      <svg viewBox="-110 -110 220 220" role="img" aria-label={`${centerLabel}: ${totalLabel}`} style={rtl ? { transform: "scaleX(-1)" } : undefined}>
        <circle r={R - W / 2} fill="none" stroke="var(--fill)" strokeWidth={W} />
        {paths.map(({ s, d, single }) => single
          ? <circle key={s.key} className={`seg ${s.className}`} r={R - W / 2} fill="none" stroke="var(--k)" strokeWidth={W} />
          : <path key={s.key} className={`seg ${s.className}`} d={d!} fill="var(--k)"
              onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY, s })} onMouseLeave={() => setTip(null)} />)}
      </svg>
      <div className="center">
        <b className="num">{totalLabel}</b>
        <span>{centerLabel}</span>
        {change && <em className={change.up ? "up" : "down"}>{change.text}</em>}
      </div>
      {tip && (
        <div className="tip" style={{ left: tip.x, top: tip.y }}>
          <b>{tip.s.label}</b> · <span className="num">{fmt(tip.s.value)}</span> · <span className="num">{sum ? Math.round((tip.s.value / sum) * 100) : 0}%</span>
        </div>
      )}
      <span className="sr">{segs.map((s) => `${s.label}: ${fmt(s.value)}`).join(", ")} · {fmt(total)}</span>
    </div>
  );
}
