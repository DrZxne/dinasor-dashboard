import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { LineChart, type LSeries } from "@/components/LineChart";
import { ReportsNav, reportName, REPORTS, type ReportKey } from "@/components/ReportsNav";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { periodStats } from "@/lib/insights";
import { publishTrend, followerTrend, postTable, bestTimes, inboxReport, tagReport, type LibMetric, type PostSort, type Trend } from "@/lib/reports";
import { fmt, type Lang } from "@/lib/i18n";
import { parseRange, rangeQs, PRESETS, fmtDay } from "@/lib/range";
import { RangePicker } from "@/components/DatePicker";
import type { Platform } from "@/lib/repo";

export const dynamic = "force-dynamic";
const nf = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const n = (v: number) => (v >= 100_000 ? compact.format(v) : nf.format(Math.round(v)));
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
type SP = { r?: string; p?: string; m?: string; s?: string; net?: string; from?: string; to?: string };

const dayLabels = (lang: Lang, days: string[]) => days.map((d) => fmt(lang, `${d}T12:00:00Z`, { day: "numeric", month: "short" }));
const toSeries = (t: Trend, label: (k: string) => string): LSeries[] => t.series.map((s) => ({ key: s.key, label: label(s.key), values: s.values, className: `k-${s.key}` }));
const mins = (m: number | null, lang: Lang) => m === null ? "—" : m < 60 ? `${Math.round(m)} ${lang === "ar" ? "د" : "min"}` : m < 1440 ? `${(m / 60).toFixed(1)} ${lang === "ar" ? "س" : "h"}` : `${(m / 1440).toFixed(1)} ${lang === "ar" ? "يوم" : "d"}`;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await pageCtx();
  const { lang } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const sp = await searchParams;
  const r: ReportKey = (REPORTS as readonly string[]).includes(sp.r ?? "") && sp.r !== "overview" ? (sp.r as ReportKey) : "profiles";
  const range = parseRange(sp, 30);
  const p = range.days, end = range.now, qs = rangeQs(range);
  const net = sp.net === "instagram" || sp.net === "tiktok" ? (sp.net as Platform) : undefined;
  const { db } = runtime();
  const rq = range.custom ? { p: "custom", from: range.from, to: range.to } : { p: String(p) };
  const q = (patch: Partial<SP>) => { const o = { r, ...rq, m: sp.m, s: sp.s, net, ...patch }; return `/reports?${Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("&")}`; };
  const short = (d: string) => fmtDay(lang, d, { day: "numeric", month: "short" });
  const plat = (k: string) => PLATFORM_LABEL[k as Platform] ?? k;
  const periodName = (d: number) => (lang === "ar" ? { 7: "٧ أيام", 30: "٣٠ يومًا", 90: "٩٠ يومًا", 365: "سنة" } : { 7: "7 days", 30: "30 days", 90: "90 days", 365: "1 year" })[d as 7];
  const netSwitch = (
    <Segmented label={L("المنصة", "Network")} items={[{ label: L("الكل", "All"), href: q({ net: undefined }), active: !net }, { label: "Instagram", href: q({ net: "instagram" }), active: net === "instagram" }, { label: "TikTok", href: q({ net: "tiktok" }), active: net === "tiktok" }]} />
  );

  let body: React.ReactNode = null;
  if (r === "profiles") {
    const m: LibMetric = (["views", "engagements", "likes", "comments", "shares", "posts"] as const).includes(sp.m as "views") ? (sp.m as LibMetric) : "views";
    const t = publishTrend(db, p, m, end);
    const names: Record<LibMetric, string> = { views: L("المشاهدات", "Views"), engagements: L("التفاعلات", "Engagements"), likes: L("الإعجابات", "Likes"), comments: L("التعليقات", "Comments"), shares: L("المشاركات", "Shares"), posts: L("المنشورات", "Posts") };
    const rows = postTable(db, p, "date", undefined, end);
    const ps = periodStats(db, p, end);
    const per = (["instagram", "tiktok"] as Platform[]).map((pl) => {
      const rs = rows.filter((x) => x.platform === pl);
      const views = rs.reduce((a, x) => a + x.views, 0), eng = rs.reduce((a, x) => a + x.engagements, 0);
      const acct = ps.platforms.find((x) => x.platform === pl);
      return { pl, posts: rs.length, views, eng, rate: views ? eng / views : 0, avg: rs.length ? views / rs.length : 0, all: acct?.viewsFrom === "account" ? acct.views : null };
    });
    body = (
      <>
        <section className="panel">
          <div className="chart-head">
            <h2>{names[m]} <span className="muted">· {L("حسب يوم النشر", "by publish day")}</span></h2>
            <div className="chips">{(Object.keys(names) as LibMetric[]).map((k) => <Link key={k} scroll={false} className="chip ghost" aria-current={k === m ? "true" : undefined} href={q({ m: k })}>{names[k]}</Link>)}</div>
          </div>
          <LineChart labels={dayLabels(lang, t.days)} series={toSeries(t, plat)} empty={L("لا منشورات في هذه الفترة", "No posts in this period")} />
        </section>
        <section className="panel">
          <h2>{L("مقارنة الحسابات", "Profiles side by side")}</h2>
          <table className="table">
            <thead><tr><th>{L("الحساب", "Profile")}</th><th title={L("كل المشاهدات التي وصلت للحساب في الفترة، ومنها المنشورات القديمة", "Every view the account got in the period, old posts included")}>{L("مشاهدات المنشورات", "Post views")}</th><th>{L("منشورات", "Posts")}</th><th>{L("مشاهدات منشورات الفترة", "Views on these posts")}</th><th>{L("متوسط المشاهدات", "Avg views")}</th><th>{L("تفاعلات", "Engagements")}</th><th>{L("نسبة التفاعل", "Eng. rate")}</th></tr></thead>
            <tbody>{per.map((x) => <tr key={x.pl}><td><span className={`k-${x.pl} sw`}><i /><Icon name={x.pl} size="sm" />{plat(x.pl)}</span></td><td className="num">{x.all === null ? "—" : n(x.all)}</td><td className="num">{x.posts}</td><td className="num">{n(x.views)}</td><td className="num">{n(x.avg)}</td><td className="num">{n(x.eng)}</td><td className="num">{pct(x.rate)}</td></tr>)}</tbody>
          </table>
        </section>
      </>
    );
  } else if (r === "audience") {
    const t = followerTrend(db, p, end);
    const rows = t.series.map((s) => { const v = s.values.filter(Number.isFinite); return { key: s.key, now: v.at(-1) ?? null, first: v[0] ?? null }; });
    body = (
      <>
        <div className="metrics">
          {rows.map((x) => (
            <div key={x.key} className="metric"><span>{plat(x.key)}</span><b className="num">{x.now === null ? "—" : nf.format(x.now)}</b>
              <em className={x.now !== null && x.first !== null ? (x.now >= x.first ? "up" : "down") : undefined}>{x.now !== null && x.first !== null ? `${x.now >= x.first ? "+" : ""}${nf.format(x.now - x.first)} · ${periodName(p)}` : " "}</em></div>
          ))}
        </div>
        <section className="panel">
          <h2>{L("المتابعون", "Followers")}</h2>
          <LineChart zero={false} labels={dayLabels(lang, t.days)} series={toSeries(t, plat)} empty={L("تُجمع الأرقام كل ساعة. سيظهر الرسم بعد أول يومين.", "Numbers are collected hourly. The chart fills in after the first couple of days.")} />
          <p className="muted small" style={{ marginTop: 10 }}>{L("يبدأ السجل من يوم ربط الحسابات.", "History starts from the day the accounts were connected.")}</p>
        </section>
      </>
    );
  } else if (r === "posts") {
    const sort: PostSort = (["date", "views", "engagements", "rate", "likes", "comments", "shares"] as const).includes(sp.s as "date") ? (sp.s as PostSort) : "date";
    const rows = postTable(db, p, sort, net, end);
    const th = (k: PostSort, label: string) => <th><Link scroll={false} href={q({ s: k })} aria-current={sort === k ? "true" : undefined}>{label}{sort === k ? " ↓" : ""}</Link></th>;
    body = (
      <section className="panel">
        <div className="chart-head"><h2>{L(`${rows.length} منشور`, `${rows.length} posts`)}</h2>{netSwitch}</div>
        {rows.length === 0 ? <p className="empty-line">{L("لا منشورات في هذه الفترة", "No posts in this period")}</p> : (
          <div className="table-wrap">
            <table className="table posts-table">
              <thead><tr><th>{L("المنشور", "Post")}</th>{th("date", L("التاريخ", "Date"))}{th("views", L("مشاهدات", "Views"))}{th("likes", L("إعجابات", "Likes"))}{th("comments", L("تعليقات", "Comments"))}{th("shares", L("مشاركات", "Shares"))}{th("engagements", L("تفاعلات", "Engagements"))}{th("rate", L("النسبة", "Rate"))}</tr></thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id}>
                    <td><a className="prow" href={x.permalink ?? "#"} target="_blank" rel="noreferrer">
                      <span className="pthumb">{x.thumbnail ? <img src={x.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Icon name={x.platform} />}</span>
                      <span className="pmain"><span className="pcap" dir="auto">{x.caption || "—"}</span><small className="muted"><Icon name={x.platform} size="sm" />{plat(x.platform)}{x.campaign ? ` · ${x.campaign}` : ""}{x.tags?.format ? ` · ${x.tags.format}` : ""}</small></span>
                    </a></td>
                    <td className="num nowrap">{x.publishedAt ? fmt(lang, x.publishedAt, { day: "numeric", month: "short" }) : "—"}</td>
                    <td className="num">{n(x.views)}</td><td className="num">{n(x.likes)}</td><td className="num">{n(x.comments)}</td><td className="num">{n(x.shares)}</td><td className="num">{n(x.engagements)}</td><td className="num">{pct(x.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  } else if (r === "times") {
    const h = bestTimes(db, net);
    // Scale on slots with 2+ posts so one viral post does not wash out the map.
    const max = Math.max(0.0001, ...h.cells.filter((c) => c.posts >= 2).map((c) => c.rate), ...(h.cells.some((c) => c.posts >= 2) ? [] : h.cells.map((c) => c.rate)));
    const dow = (d: number) => fmt(lang, new Date(Date.UTC(2026, 10, 29 + d, 12)), { weekday: "short" }); // 2026-11-29 is a Sunday
    const hour = (hh: number) => `${String(hh).padStart(2, "0")}:00`;
    body = (
      <>
        <section className="panel">
          <div className="chart-head"><h2>{L("أفضل الأوقات المقترحة", "Recommended times")}</h2>{netSwitch}</div>
          {h.best.length === 0 ? <p className="muted">{L("نحتاج منشورين على الأقل في نفس الوقت لنقترح. كلما نشرت أكثر صارت التوصية أدق.", "We need at least two posts in the same slot to recommend it. The more you post, the sharper this gets.")}</p> : (
            <div className="best">{h.best.map((b, i) => (
              <div key={i} className="best-slot"><span className="rank num">{i + 1}</span><b>{dow(b.dow)} · {hour(b.hour)}</b><small className="muted">{L(`تفاعل ${pct(b.rate)} · ${b.posts} منشورات`, `${pct(b.rate)} engagement · ${b.posts} posts`)}</small></div>
            ))}</div>
          )}
          <p className="muted small" style={{ marginTop: 12 }}>{L(`محسوبة من ${h.posts} منشورًا خلال آخر ٤ أشهر، بتوقيت الرياض. تظهر هذه الأوقات أيضًا عند إنشاء منشور.`, `Based on ${h.posts} posts from the last 4 months, Riyadh time. These times also show up when you create a post.`)}</p>
        </section>
        <section className="panel">
          <h2>{L("نسبة التفاعل حسب اليوم والساعة", "Engagement rate by day and hour")}</h2>
          <div className="heat" dir="ltr">
            <span />{Array.from({ length: 8 }, (_, b) => <span key={b} className="hh num">{hour(b * 3)}</span>)}
            {Array.from({ length: 7 }, (_, d) => [<span key={`d${d}`} className="hd">{dow(d)}</span>, ...Array.from({ length: 8 }, (_, b) => {
                const c = h.cells[d * 8 + b];
                return <span key={`${d}-${b}`} className={`hc${c.posts ? "" : " none"}`} style={{ ["--a" as string]: c.posts ? 0.12 + 0.88 * Math.min(1, c.rate / max) : 0 }}
                  title={c.posts ? `${dow(d)} ${hour(b * 3)}–${hour(b * 3 + 3)} · ${pct(c.rate)} · ${c.posts} ${L("منشور", "posts")} · ${n(c.views)} ${L("مشاهدة بالمتوسط", "avg views")}` : `${dow(d)} ${hour(b * 3)} · ${L("لا منشورات", "no posts")}`}>
                  {c.posts ? <span className="num">{pct(c.rate)}</span> : null}</span>;
              })]).flat()}
          </div>
          <div className="legend"><span>{L("أقل", "Lower")}</span><span className="ramp" /><span>{L("أعلى", "Higher")}</span></div>
        </section>
      </>
    );
  } else if (r === "inbox") {
    const x = inboxReport(db, p, end);
    const tiles: [string, string][] = [[L("رسائل واردة", "Received"), nf.format(x.received)], [L("رُدّ عليها", "Replied"), nf.format(x.replied)], [L("نسبة المعالجة", "Handled"), pct(x.rate)], [L("متوسط وقت الرد", "Median reply time"), mins(x.medianMinutes, lang)], [L("ما زالت مفتوحة", "Still open"), nf.format(x.open)]];
    body = (
      <>
        <div className="metrics">{tiles.map(([k, v]) => <div key={k} className="metric"><span>{k}</span><b className="num">{v}</b><em /></div>)}</div>
        <section className="panel">
          <h2>{L("الوارد مقابل المُجاب يوميًا", "Received vs answered, per day")}</h2>
          <LineChart labels={dayLabels(lang, x.trend.days)} series={[{ key: "received", label: L("واردة", "Received"), values: x.trend.series[0].values, className: "k-recv" }, { key: "answered", label: L("مُجابة", "Answered"), values: x.trend.series[1].values, className: "k-ans" }]} empty={L("لا رسائل في هذه الفترة", "No messages in this period")} />
        </section>
        <div className="grid2" style={{ marginTop: 18 }}>
          <section className="panel">
            <h2>{L("الفريق", "Team")}</h2>
            {x.people.length === 0 ? <p className="muted">{L("لا ردود من الفريق بعد", "No team replies yet")}</p> : (
              <table className="table"><thead><tr><th>{L("الشخص", "Person")}</th><th>{L("ردود", "Replies")}</th><th>{L("أكملها", "Completed")}</th><th>{L("وقت الرد", "Reply time")}</th></tr></thead>
                <tbody>{x.people.map((pp) => <tr key={pp.name}><td>{pp.name}</td><td className="num">{pp.replies}</td><td className="num">{pp.completed}</td><td className="num">{mins(pp.medianMinutes, lang)}</td></tr>)}</tbody></table>
            )}
            {x.auto > 0 && <p className="muted small" style={{ marginTop: 10 }}>{L(`و${x.auto} رد آلي`, `Plus ${x.auto} auto-replies`)}</p>}
          </section>
          <section className="panel">
            <h2>{L("حسب المنصة", "By network")}</h2>
            <table className="table"><thead><tr><th>{L("المنصة", "Network")}</th><th>{L("تعليقات", "Comments")}</th><th>{L("رسائل خاصة", "DMs")}</th></tr></thead>
              <tbody>{x.byPlatform.map((b) => <tr key={b.platform}><td><Icon name={b.platform} size="sm" /> {plat(b.platform)}</td><td className="num">{b.comments}</td><td className="num">{b.dms}</td></tr>)}</tbody></table>
          </section>
        </div>
      </>
    );
  } else if (r === "tags") {
    const g = tagReport(db, p, end);
    const table = (title: string, rows: { name: string; posts: number; avgViews: number; rate: number }[], hint: string) => (
      <section className="panel">
        <h2>{title}</h2>
        {rows.length === 0 ? <p className="muted">{hint}</p> : (
          <table className="table"><thead><tr><th>{L("الاسم", "Name")}</th><th>{L("منشورات", "Posts")}</th><th>{L("متوسط المشاهدات", "Avg views")}</th><th>{L("نسبة التفاعل", "Eng. rate")}</th></tr></thead>
            <tbody>{rows.map((x) => { const top = rows[0].avgViews || 1; return <tr key={x.name}><td dir="auto">{x.name}</td><td className="num">{x.posts}</td><td className="num"><span className="cellbar" style={{ ["--w" as string]: `${(x.avgViews / top) * 100}%` }} />{n(x.avgViews)}</td><td className="num">{pct(x.rate)}</td></tr>; })}</tbody></table>
        )}
      </section>
    );
    const aiHint = L("تُوسم المنشورات تلقائيًا بعد إضافة مفتاح Anthropic في الإعدادات.", "Posts get tagged automatically once the Anthropic key is added in Settings.");
    body = (
      <div className="grid2">
        {table(L("الحملات", "Campaigns"), g.campaign, L("أضف منشورات إلى حملة من صفحة الحملات.", "Add posts to a campaign from the Campaigns page."))}
        {table(L("نوع المحتوى", "Media type"), g.mediaType, L("لا بيانات", "No data"))}
        {table(L("الصيغة", "Format"), g.format, aiHint)}
        {table(L("الموضوع", "Topic"), g.topic, aiHint)}
      </div>
    );
  }

  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{reportName(r, lang)}</h1><p>{r === "times" ? L("آخر ٤ أشهر · بتوقيت الرياض", "Last 4 months · Riyadh time") : range.custom ? `${short(range.from)} – ${short(range.to)}` : L(`آخر ${periodName(p)}`, `Last ${periodName(p)}`)}</p></div>
        <div className="ov-controls">
          {r !== "times" && <Segmented label={L("الفترة", "Period")} items={PRESETS.map((d) => ({ label: periodName(d), href: q({ p: String(d), from: undefined, to: undefined }), active: !range.custom && p === d }))} />}
          {r !== "times" && <RangePicker lang={lang} base={`/reports?r=${r}${sp.m ? `&m=${sp.m}` : ""}${sp.s ? `&s=${sp.s}` : ""}${net ? `&net=${net}` : ""}`} from={range.custom ? range.from : undefined} to={range.custom ? range.to : undefined} active={range.custom} />}
          <a className="btn" href={`/api/reports/csv?r=${r}&${qs}`}><Icon name="download" size="sm" />CSV</a>
        </div>
      </div>
      <ReportsNav active={r} lang={lang} qs={qs} />
      {body}
    </Shell>
  );
}
