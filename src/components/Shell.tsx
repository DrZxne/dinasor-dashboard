import Link from "next/link";
import { Icon } from "./Icon";
import { NavLinks, TabBar, type NavGroup } from "./Nav";
import { PrefsSwitch } from "./PrefsSwitch";
import type { PageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { shownNets, NET_LABEL } from "@/lib/platform";

export function Shell({ ctx, children }: { ctx: PageCtx; children: React.ReactNode }) {
  const { t, user } = ctx;
  const nets = shownNets(runtime().db, ctx.lines);
  const L = (ar: string, en: string) => (ctx.lang === "ar" ? ar : en);
  const STATE = { on: "st_on_time", stopped: "st_stopped", off: "st_off", hand: "st_hand" } as const;
  const line = (n: string) => ctx.lines.find((l) => l.platform === n);
  // Daily things up front (home, messages, calendar, numbers, each platform); the rest folds into "More".
  const groups: NavGroup[] = [
    { items: [
      { href: "/", icon: "today", label: t("nav_today"), count: ctx.needsCount },
      { href: "/inbox", icon: "inbox", label: t("nav_inbox"), count: ctx.inboxCount },
      { href: "/calendar", icon: "calendar", label: t("nav_calendar") },
      { href: "/overview", icon: "chart", label: L("نظرة عامة", "Overview"), also: ["/reports"] },
    ] },
    { label: L("المنصات", "Platforms"), items: nets.map((n) => {
      const l = line(n);
      return { href: `/platforms/${n}`, icon: n, label: NET_LABEL[n], state: l?.state, hint: l ? t(STATE[l.state]) : undefined };
    }) },
    { label: t("nav_more"), fold: true, items: [
      { href: "/tasks", icon: "tasks", label: t("nav_tasks"), count: ctx.tasksCount },
      { href: "/campaigns", icon: "flag", label: t("nav_campaigns") },
      { href: "/library", icon: "folder", label: t("nav_library") },
      { href: "/plan", icon: "edit", label: t("nav_plan") },
      { href: "/facts", icon: "note", label: t("nav_facts") },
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
        <Link href="/settings" className="icon-btn" aria-label={t("nav_settings")}><Icon name="settings" /></Link>
      </header>
      <main className="main">{children}</main>
      <TabBar items={[tab("/"), tab("/inbox"), ...(ctx.can("editor") ? [{ href: "/compose", icon: "plus", label: t("nav_compose"), fab: true }] : []), tab("/calendar"), { href: "/more", icon: "grid", label: t("nav_more"), also: ["/more", "/platforms", "/overview", "/reports", "/tasks", "/campaigns", "/library", "/plan", "/facts", "/team", "/activity", "/settings"] }]} />
    </div>
  );
}
