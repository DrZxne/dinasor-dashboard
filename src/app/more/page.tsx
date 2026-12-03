import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { shownNets, NET_LABEL } from "@/lib/platform";

export const dynamic = "force-dynamic";

/** Phone menu for the screens that don't fit the bottom bar. */
export default async function MorePage() {
  const ctx = await pageCtx();
  const { t } = ctx;
  const links = [
    ["/tasks", "tasks", t("nav_tasks")], ["/overview", "chart", t("nav_reports")], ["/campaigns", "flag", t("nav_campaigns")], ["/library", "folder", t("nav_library")],
    ["/plan", "edit", t("nav_plan")], ["/facts", "note", t("nav_facts")], ["/calendar", "calendar", t("nav_calendar")],
    ["/activity", "history", t("nav_activity")], ["/team", "team", t("nav_team")], ["/settings", "settings", t("nav_settings")],
  ] as const;
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("more_title")}</h1></div></div>
      <section className="panel"><div className="rows">
        {links.map(([href, icon, label]) => (
          <Link key={href} href={href} className="row" style={{ textDecoration: "none", color: "inherit" }}>
            <span className="r-main"><span className="plat"><Icon name={icon} /></span><b>{label}</b></span><Icon name="chevron" size="sm" className="flip" />
          </Link>
        ))}
      </div></section>
      <section className="panel" style={{ marginTop: 16 }}><div className="rows">
        {shownNets(runtime().db, ctx.lines).map((n) => (
          <Link key={n} href={`/platforms/${n}`} className="row" style={{ textDecoration: "none", color: "inherit" }}>
            <span className="r-main"><span className="plat"><Icon name={n} /></span><b>{NET_LABEL[n]}</b></span><Icon name="chevron" size="sm" className="flip" />
          </Link>
        ))}
      </div></section>
    </Shell>
  );
}
