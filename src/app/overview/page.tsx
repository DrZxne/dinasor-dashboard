import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { Ring } from "@/components/Ring";
import { OverviewActions } from "@/components/OverviewActions";
import { ReportsNav } from "@/components/ReportsNav";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { periodStats, latestReport, type Period, type Totals } from "@/lib/insights";
import { fmt } from "@/lib/i18n";
import { parseRange, rangeQs, PRESETS, fmtDay } from "@/lib/range";
import { RangePicker } from "@/components/DatePicker";

export const dynamic = "force-dynamic";
type Metric = keyof Totals;
const METRICS: Metric[] = ["views", "likes", "comments", "shares", "followers"];
const nf = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const n = (v: number) => (v >= 100_000 ? compact.format(v) : nf.format(v));

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ p?: string; m?: string; from?: string; to?: string }> }) {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const sp = await searchParams;
  const range = parseRange(sp, 7);
  const days: Period = range.days;
  const metric: Metric = (METRICS as string[]).includes(sp.m ?? "") ? (sp.m as Metric) : "views";
  const { db } = runtime();
  const s = periodStats(db, days, range.now);
  const report = latestReport(db);
  const href = (qs: string, m: string) => `/overview?${qs}&m=${m}`;
  const presetName = (d: number) => (lang === "ar" ? { 7: "٧ أيام", 30: "٣٠ يومًا", 90: "٩٠ يومًا", 365: "سنة" } : { 7: "7 days", 30: "30 days", 90: "90 days", 365: "1 year" })[d as 7];
  const short = (d: string) => fmtDay(lang, d, { day: "numeric", month: "short" });
  const periodLabel = (_d?: number) => (range.custom ? (range.from === range.to ? short(range.from) : `${short(range.from)} – ${short(range.to)}`) : presetName(range.days));
  const qs = rangeQs(range);
  const at = s.allTime.total;

  const change = (m: Metric): { text: string; up: boolean } | null => {
    if (m === "followers") return s.total.followersChange === null ? null : { text: `${s.total.followersChange >= 0 ? "+" : ""}${nf.format(s.total.followersChange)}`, up: s.total.followersChange >= 0 };
    if (!s.previous || !s.previous[m]) return null;
    const pct = Math.round(((s.total[m] - s.previous[m]) / s.previous[m]) * 100);
    return { text: pct >= 300 ? `▲ ×${(s.total[m] / s.previous[m]).toFixed(1)}` : `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}%`, up: pct >= 0 };
  };
  const ch = change(metric);
  const sum = s.platforms.reduce((x, r) => x + r[metric], 0);

  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("overview_title")}</h1><p>{s.updated ? `${t("updated_at")} ${fmt(lang, `${s.updated}T12:00:00Z`, { day: "numeric", month: "long" })}` : t("no_data")}</p></div>
        <div className="ov-controls">
          <Segmented label={t("overview_title")} items={PRESETS.map((d) => ({ label: presetName(d), href: href(`p=${d}`, metric), active: !range.custom && days === d }))} />
          <RangePicker lang={lang} base={`/overview?m=${metric}`} from={range.custom ? range.from : undefined} to={range.custom ? range.to : undefined} active={range.custom} />
          {ctx.can("editor") && <OverviewActions labels={{ refresh: t("refresh"), report: t("write_report"), err: t("err_generic") }} />}
        </div>
      </div>

      <ReportsNav active="overview" lang={lang} qs={qs} />
      <div className="metrics">
        {METRICS.map((m) => {
          const c = change(m);
          return (
            <Link key={m} href={href(qs, m)} scroll={false} className="metric" aria-current={metric === m ? "page" : undefined}>
              <span>{t(m)}</span>
              <b className="num">{n(s.total[m])}</b>
              <em className={c ? (c.up ? "up" : "down") : undefined}>{c?.text ?? " "}</em>
            </Link>
          );
        })}
      </div>

      {at.posts > 0 && (
        <p className="all-time num">
          <span>{lang === "ar" ? "منذ البداية" : "All time"}{at.since ? ` (${fmt(lang, at.since, { month: "short", year: "numeric" })})` : ""}:</span>
          <span><b>{n(at.views)}</b> {t("views")}</span><span><b>{n(at.likes)}</b> {t("likes")}</span><span><b>{n(at.comments)}</b> {t("comments")}</span>
          <span><b>{n(at.shares)}</b> {t("shares")}</span><span><b>{nf.format(at.posts)}</b> {lang === "ar" ? "منشور" : "posts"}</span>
          <span className="muted small">· {lang === "ar" ? "أرقام الفترة تحسب المنشورات التي نُشرت فيها" : "period numbers count posts published in that period"}</span>
        </p>
      )}

      <section className="panel ring-card">
            <Ring rtl={lang === "ar"} total={s.total[metric]} totalLabel={n(s.total[metric])} centerLabel={`${t(metric)} · ${periodLabel(days)}`} change={ch}
              segs={s.platforms.map((r) => ({ key: r.platform, label: PLATFORM_LABEL[r.platform], value: r[metric], className: `k-${r.platform}` }))} />
            <div className="share">
              {s.platforms.length === 0 && <p className="muted">{t("no_data")}</p>}
              {s.platforms.map((r) => {
                const pct = sum ? Math.round((r[metric] / sum) * 100) : 0;
                return (
                  <div key={r.platform} className={`share-row k-${r.platform}`}>
                    <i />
                    <span className="nm"><Icon name={r.platform} size="sm" />{PLATFORM_LABEL[r.platform]}</span>
                    <b className="num">{nf.format(r[metric])}</b>
                    <span className="pct num">{pct}%</span>
                    <span className="bar"><span style={{ width: `${pct}%` }} /></span>
                    <small className="num">{nf.format(r.followers)} {t("followers")} · {r.posts} {lang === "ar" ? "منشور" : "posts"}</small>
                  </div>
                );
              })}
            </div>
          </section>

      <div className="ov-grid" style={{ marginTop: 22 }}>
          <section>
            <div className="section-title"><h2>{t("top_posts")}</h2></div>
            {s.top.length === 0 ? <p className="empty-line">—</p> : (
              <div className="thumbs">
                {s.top.map((p) => (
                  <a key={p.id} className="thumb" href={p.permalink ?? "#"} target="_blank" rel="noreferrer">
                    <span className="tframe">
                      {p.thumbnail ? <img src={p.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="tph"><img src="/brand/mascot.png" alt="" /></span>}
                      <span className="tplat"><Icon name={p.platform} size="sm" /></span>
                      <span className="tstat num"><span>▶ {n(p.views)}</span><span>♥ {n(p.likes)}</span></span>
                    </span>
                    <span className="tcap" dir="auto">{p.caption || (p.publishedAt ? fmt(lang, p.publishedAt, { day: "numeric", month: "short" }) : "")}</span>
                  </a>
                ))}
              </div>
            )}
          </section>
        <aside className="panel">
          <h2>{t("weekly_report")}</h2>
          {report ? <div className="report" dir="auto">{report.body.split("\n").map((l, i) => (l.startsWith("*") ? <h3 key={i}>{l.replace(/\*/g, "")}</h3> : l ? <p key={i}>{l}</p> : null))}</div>
            : <p className="muted" style={{ marginTop: 8 }}>{lang === "ar" ? "يصلك كل أحد الساعة ٧ مساءً." : "Arrives every Sunday at 19:00."}</p>}
        </aside>
      </div>
    </Shell>
  );
}
