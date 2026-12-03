import Link from "next/link";
import { Icon } from "./Icon";
import { NavLinks, TabBar, type NavGroup } from "./Nav";
import { PrefsSwitch } from "./PrefsSwitch";
import { LineStatus } from "./LineStatus";
import type { PageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { shownNets, NET_LABEL } from "@/lib/platform";

export function Shell({ ctx, children }: { ctx: PageCtx; children: React.ReactNode }) {
  const { t, user } = ctx;
  const nets = shownNets(runtime().db, ctx.lines);
  const groups: NavGroup[] = [
    { items: [{ href: "/", icon: "today", label: t("nav_today"), count: ctx.needsCount }] },
    { label: t("g_engage"), items: [
      { href: "/inbox", icon: "inbox", label: t("nav_inbox"), count: ctx.inboxCount },
      { href: "/tasks", icon: "tasks", label: t("nav_tasks"), count: ctx.tasksCount },
    ] },
    { label: t("g_publish"), items: [
      { href: "/calendar", icon: "calendar", label: t("nav_calendar") },
      { href: "/campaigns", icon: "flag", label: t("nav_campaigns") },
      { href: "/library", icon: "folder", label: t("nav_library") },
      { href: "/plan", icon: "edit", label: t("nav_plan") },
      { href: "/facts", icon: "note", label: t("nav_facts") },
    ] },
    { label: t("g_analyze"), items: [{ href: "/overview", icon: "chart", label: t("nav_reports"), also: ["/reports"] }] },
    // One page per platform: its numbers, every post, its comments and DMs.
    { label: ctx.lang === "ar" ? "المنصات" : "Platforms", items: nets.map((n) => ({ href: `/platforms/${n}`, icon: n, label: NET_LABEL[n] })) },
    { label: t("g_workspace"), items: [
      { href: "/team", icon: "team", label: t("nav_team") },
      { href: "/activity", icon: "history", label: t("nav_activity") },
      { href: "/settings", icon: "settings", label: t("nav_settings") },
    ] },
  ];
  const all = groups.flatMap((g) => g.items);
  const tab = (h: string) => all.find((i) => i.href === h)!;
  const roleLabel = t(`r_${user.role}` as "r_admin");
  return (
    <div className="shell">
      <aside className="rail" aria-label={t("appName")}>
        <Link href="/" className="brand"><img src="/brand/01-cutout.png" alt="" /><span><b>{t("appName")}</b><small>{t("appSub")}</small></span></Link>
        {ctx.can("editor") && <Link href="/compose" className="btn primary compose-btn"><Icon name="plus" size="sm" />{t("nav_compose")}</Link>}
        <NavLinks groups={groups} />
        <div className="rail-foot">
          <span className="rail-label">{t("line_status")}</span>
          <LineStatus lines={ctx.lines} t={t} />
          <PrefsSwitch prefs={ctx.prefs} labels={{ light: t("theme_light"), dark: t("theme_dark"), system: t("theme_system"), lang: t("language") }} />
          <div className="me">
            <span className="avatar">{[...user.name][0]}</span>
            <span><b>{user.name}</b><small>{roleLabel}</small></span>
            <form action="/api/logout" method="post"><button className="icon-btn" aria-label={t("signOut")} title={t("signOut")}><Icon name="logout" className="flip" /></button></form>
          </div>
        </div>
      </aside>
      <header className="topbar">
        <Link href="/" className="brand"><img src="/brand/01-cutout.png" alt="" /><span><b>{t("appName")}</b></span></Link>
        <span className="spacer" />
        <Link href="/tasks" className="icon-btn badge-wrap" aria-label={t("nav_tasks")}><Icon name="tasks" />{ctx.tasksCount ? <span className="count num">{ctx.tasksCount}</span> : null}</Link>
        <Link href="/settings" className="icon-btn" aria-label={t("nav_settings")}><Icon name="settings" /></Link>
      </header>
      <main className="main">{children}</main>
      <TabBar items={[tab("/"), tab("/inbox"), ...(ctx.can("editor") ? [{ href: "/compose", icon: "plus", label: t("nav_compose"), fab: true }] : []), tab("/calendar"), { href: "/more", icon: "settings", label: t("nav_more") }]} />
    </div>
  );
}
