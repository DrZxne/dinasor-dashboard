import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { pageCtx } from "@/lib/page";

export const dynamic = "force-dynamic";

/** Phone menu for the screens that don't fit the bottom bar. */
export default async function MorePage() {
  const ctx = await pageCtx();
  const { t } = ctx;
  const links = [
    ["/overview", "activity", t("nav_overview")], ["/plan", "calendar", t("nav_plan")], ["/facts", "plus", t("nav_facts")],
    ["/calendar", "calendar", t("nav_calendar")], ["/activity", "clock", t("nav_activity")], ["/team", "team", t("nav_team")], ["/settings", "settings", t("nav_settings")],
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
    </Shell>
  );
}
