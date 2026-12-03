import Link from "next/link";
import { Fragment } from "react";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { Ring } from "@/components/Ring";
import { OverviewActions } from "@/components/OverviewActions";
import { ReportsNav } from "@/components/ReportsNav";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { services } from "@/lib/services";
import { periodReach, periodDays } from "@/lib/account-daily";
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
  const { db, z } = services();
  const s = periodStats(db, days, range.now);
  const pd = periodDays(days, range.now);
  const reach = await periodReach(db, z, pd.from, pd.to);
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const label = (m: Metric) => (m === "views" ? L("مشاهدات المنشورات", "Post views") : t(m));
  const fromPosts = s.platforms.filter((r) => r.viewsFrom === "posts" && (r.platform === "instagram" || r.platform === "tiktok"));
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
      <div className="metrics m6">
        {METRICS.map((m) => {
          const c = change(m);
          return (
            <Fragment key={m}>
              <Link href={href(qs, m)} scroll={false} className="metric" aria-current={metric === m ? "page" : undefined}>
                <span>{label(m)}</span>
                <b className="num">{n(s.total[m])}</b>
                <em className={c ? (c.up ? "up" : "down") : undefined}>{c?.text ?? " "}</em>
              </Link>
              {m === "views" && (
                <div className="metric static" title={L("عدد الحسابات المختلفة التي شاهدت محتواك على إنستغرام", "Different accounts that saw your Instagram content")}>
                  <span>{L("الوصول", "People reached")}</span>
                  <b className="num">{reach === null ? "—" : n(reach)}</b>
                  <em className="muted">{reach === null && days > 90 ? L("إنستغرام · حتى ٩٠ يومًا", "Instagram · up to 90 days") : L("إنستغرام فقط", "Instagram only")}</em>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      <details className="views-note"><summary>{L("كيف نحسب هذه الأرقام", "How these numbers are counted")}</summary><p>
        {L("مشاهدات المنشورات: كل مشاهدة وصلت لحساباتك في هذه الفترة، ومنها مشاهدات المنشورات القديمة، كما يحسبها تيك توك وإنستغرام",
          "Post views: every view your accounts got in this period, old posts included, as TikTok and Instagram count them")}
        {s.viewsUpTo ? L(` (حتى ${fmtDay(lang, s.viewsUpTo, { day: "numeric", month: "short" })}، فالتطبيقات تتأخر يومًا أو يومين). `, ` (up to ${fmtDay(lang, s.viewsUpTo, { day: "numeric", month: "short" })}; the apps run a day or two behind). `) : ". "}
        {L("الوصول: عدد الحسابات المختلفة على إنستغرام؛ تيك توك لا يشارك هذا الرقم. ", "People reached: different accounts on Instagram; TikTok doesn't share this number. ")}
        {L(`الإعجابات والتعليقات والمشاركات تحسب المنشورات التي نُشرت في الفترة، ومشاهدات هذه المنشورات ${n(s.total.postViews)}.`,
          `Likes, comments and shares count posts published in the period; those posts have ${n(s.total.postViews)} views.`)}
        {fromPosts.length > 0 && ` ${L(`${fromPosts.map((r) => PLATFORM_LABEL[r.platform]).join(" و")}: أرقامه اليومية لا تغطي هذه الفترة بعد، فمشاهداته هنا للمنشورات التي نُشرت فيها.`,
          `${fromPosts.map((r) => PLATFORM_LABEL[r.platform]).join(" and ")}: daily figures don't cover this period yet, so its views here are for posts published in it.`)}`}
      </p></details>

      {at.posts > 0 && (
        <p className="all-time num">
          <span>{lang === "ar" ? "منذ البداية" : "All time"}{at.since ? ` (${fmt(lang, at.since, { month: "short", year: "numeric" })})` : ""}:</span>
          <span><b>{n(at.views)}</b> {L("مشاهدة لمنشوراتنا", "views on our posts")}</span><span><b>{n(at.likes)}</b> {t("likes")}</span><span><b>{n(at.comments)}</b> {t("comments")}</span>
          <span><b>{n(at.shares)}</b> {t("shares")}</span><span><b>{nf.format(at.posts)}</b> {lang === "ar" ? "منشور" : "posts"}</span>
        </p>
      )}

      <section className="panel ring-card">
            <Ring rtl={lang === "ar"} total={s.total[metric]} totalLabel={n(s.total[metric])} centerLabel={`${label(metric)} · ${periodLabel(days)}`} change={ch}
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
