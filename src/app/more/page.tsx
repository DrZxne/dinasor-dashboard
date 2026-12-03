import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { shownNets, NET_LABEL } from "@/lib/platform";

export const dynamic = "force-dynamic";

/** Phone menu: the daily pages first (each platform, the overview), then everything else. */
export default async function MorePage() {
  const ctx = await pageCtx();
  const { t } = ctx;
  const L = (ar: string, en: string) => (ctx.lang === "ar" ? ar : en);
  const daily: [string, string, string, string?][] = [
    ...shownNets(runtime().db, ctx.lines).map((n): [string, string, string, string?] => [`/platforms/${n}`, n, NET_LABEL[n], ctx.lines.find((l) => l.platform === n)?.state]),
    ["/overview", "chart", L("نظرة عامة", "Overview")],
  ];
  const rest: [string, string, string, number?][] = [
    ["/tasks", "tasks", t("nav_tasks"), ctx.tasksCount], ["/campaigns", "flag", t("nav_campaigns")], ["/library", "folder", t("nav_library")],
    ["/plan", "edit", t("nav_plan")], ["/facts", "note", t("nav_facts")], ["/team", "team", t("nav_team")],
    ["/activity", "history", t("nav_activity")], ["/settings", "settings", t("nav_settings")],
  ];
  const Row = ({ href, icon, label, count, state }: { href: string; icon: string; label: string; count?: number; state?: string }) => (
    <Link href={href} className="row mrow">
      <span className="r-main"><span className="plat"><Icon name={icon} /></span><b>{label}</b></span>
      <span className="r-end">{count ? <span className="badge num">{count}</span> : null}{state && <span className={`ndot ${state}`} />}<Icon name="chevron" size="sm" className="flip" /></span>
    </Link>
  );
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("more_title")}</h1></div></div>
      <section className="panel"><div className="rows">
        {daily.map(([href, icon, label, state]) => <Row key={href} href={href} icon={icon} label={label} state={state} />)}
      </div></section>
      <section className="panel" style={{ marginTop: 14 }}><div className="rows">
        {rest.map(([href, icon, label, count]) => <Row key={href} href={href} icon={icon} label={label} count={count} />)}
      </div></section>
    </Shell>
  );
}
