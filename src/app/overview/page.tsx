import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { OverviewActions } from "@/components/OverviewActions";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { overview, latestReport, type Totals } from "@/lib/insights";
import { fmt } from "@/lib/i18n";

export const dynamic = "force-dynamic";
const COLS: (keyof Totals)[] = ["followers", "views", "likes", "comments", "shares"];
const n = (v: number) => new Intl.NumberFormat("en").format(v);

export default async function OverviewPage() {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const { db } = runtime();
  const o = overview(db);
  const report = latestReport(db);
  const delta = (k: keyof Totals) => {
    if (!o.previous) return null;
    const d = o.total[k] - o.previous[k];
    return <span className={`num ${d >= 0 ? "" : "danger"}`} style={{ fontSize: ".78rem", color: d >= 0 ? "var(--ok)" : "var(--bad)" }}>{d >= 0 ? "+" : ""}{n(d)}</span>;
  };
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("overview_title")}</h1><p>{o.day ? `${t("updated_at")} ${o.day} · ${t("last7")}` : t("no_data")}</p></div>
        {ctx.can("editor") && <OverviewActions labels={{ refresh: t("refresh"), report: t("write_report"), err: t("err_generic") }} />}
      </div>
      <div className="compose">
        <div className="stack">
          <section className="panel" style={{ overflowX: "auto" }}>
            <table className="numtable">
              <thead><tr><th>{t("platform")}</th>{COLS.map((c) => <th key={c}>{t(c)}</th>)}</tr></thead>
              <tbody>
                {o.rows.map((r) => (
                  <tr key={r.platform}><td><span className="r-main"><Icon name={r.platform} size="sm" />{PLATFORM_LABEL[r.platform]}</span></td>{COLS.map((c) => <td key={c} className="num">{n(r[c])}</td>)}</tr>
                ))}
                <tr className="total"><td>{t("total")}</td>{COLS.map((c) => <td key={c} className="num"><b>{n(o.total[c])}</b> {delta(c)}</td>)}</tr>
              </tbody>
            </table>
            {o.previous && <p className="muted" style={{ fontSize: ".8rem", marginTop: 8 }}>± {t("vs_last_week")}</p>}
          </section>
          <section className="panel">
            <h2>{t("top_posts")}</h2>
            <div className="rows">
              {o.top.length === 0 && <p className="muted">—</p>}
              {o.top.map((p) => (
                <a key={p.id} className="row" href={p.permalink ?? "#"} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: "inherit" }}>
                  <div className="r-main"><span className="plat"><Icon name={p.platform} /></span><span style={{ minWidth: 0 }}><span className="p-cap" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.caption || "—"}</span>
                    <span className="muted num" style={{ fontSize: ".8rem" }}>{p.publishedAt ? fmt(lang, p.publishedAt, { day: "numeric", month: "short" }) : ""}</span></span></div>
                  <span className="num">{n(p.views)} · ♥ {n(p.likes)}</span>
                </a>
              ))}
            </div>
          </section>
        </div>
        <aside className="panel">
          <h2>{t("weekly_report")}</h2>
          {report ? <div className="report" dir="auto">{report.body.split("\n").map((l, i) => l.startsWith("*") ? <h3 key={i}>{l.replace(/\*/g, "")}</h3> : l ? <p key={i}>{l}</p> : null)}</div> : <p className="muted">—</p>}
        </aside>
      </div>
    </Shell>
  );
}
