import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { NavEditor } from "@/components/NavEditor";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { shownNets, NET_LABEL } from "@/lib/platform";
import { NAV_PAGES, DEFAULT_PINS, getPins, unusedPages } from "@/lib/navprefs";

export const dynamic = "force-dynamic";
const IN_TAB_BAR = ["/", "/inbox", "/calendar"];

/** Phone menu: your pinned pages and each platform first, then everything else. */
export default async function MorePage() {
  const ctx = await pageCtx();
  const { t } = ctx;
  const { db } = runtime();
  const pins = getPins(db, ctx.user.id);
  const label = (key: string) => t(key as "nav_today");
  const counts: Record<string, number> = { "/tasks": ctx.tasksCount };
  type R = { href: string; icon: string; label: string; count?: number; state?: string };
  const page = (h: string): R[] => NAV_PAGES.filter((p) => p.href === h).map((p) => ({ href: p.href, icon: p.icon, label: label(p.key), count: counts[p.href] }));
  const daily: R[] = [
    ...pins.filter((h) => !IN_TAB_BAR.includes(h)).flatMap(page),
    ...shownNets(db, ctx.lines).map((n) => ({ href: `/platforms/${n}`, icon: n, label: NET_LABEL[n], state: ctx.lines.find((l) => l.platform === n)?.state })),
  ];
  const unused = unusedPages(db);
  const rest = NAV_PAGES.filter((p) => !pins.includes(p.href) && !unused.includes(p.href)).flatMap((p) => page(p.href));
  const idle = NAV_PAGES.filter((p) => !pins.includes(p.href) && unused.includes(p.href)).flatMap((p) => page(p.href));
  const Row = ({ r }: { r: R }) => (
    <Link href={r.href} className="row mrow">
      <span className="r-main"><span className="plat"><Icon name={r.icon} /></span><b>{r.label}</b></span>
      <span className="r-end">{r.count ? <span className="badge num">{r.count}</span> : null}{r.state && <span className={`ndot ${r.state}`} />}<Icon name="chevron" size="sm" className="flip" /></span>
    </Link>
  );
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("more_title")}</h1></div></div>
      <section className="panel"><div className="rows">
        {daily.map((r) => <Row key={r.href} r={r} />)}
      </div></section>
      <section className="panel" style={{ marginTop: 14 }}><div className="rows">
        {rest.map((r) => <Row key={r.href} r={r} />)}
        <NavEditor variant="row" lang={ctx.lang} pins={pins} defaults={DEFAULT_PINS}
          pages={NAV_PAGES.map((p) => ({ href: p.href, icon: p.icon, label: label(p.key) }))} />
      </div></section>
      {idle.length > 0 && <section className="panel" style={{ marginTop: 14 }}>
        <small className="muted" style={{ display: "block", padding: "10px 14px 0" }}>{ctx.lang === "ar" ? "لم تُستخدم بعد (تظهر في القائمة بعد أول استخدام)" : "Not used yet (they join the menu once used)"}</small>
        <div className="rows">{idle.map((r) => <Row key={r.href} r={r} />)}</div>
      </section>}
    </Shell>
  );
}
