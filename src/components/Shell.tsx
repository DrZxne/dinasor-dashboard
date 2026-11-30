import Link from "next/link";
import { Icon } from "./Icon";
import { NavLinks, TabBar } from "./Nav";
import { PrefsSwitch } from "./PrefsSwitch";
import { LineStatus } from "./LineStatus";
import type { PageCtx } from "@/lib/page";

export function Shell({ ctx, children }: { ctx: PageCtx; children: React.ReactNode }) {
  const { t, user } = ctx;
  const items = [
    { href: "/", icon: "today", label: t("nav_today"), count: ctx.needsCount },
    { href: "/inbox", icon: "send", label: t("nav_inbox"), count: ctx.inboxCount },
    { href: "/calendar", icon: "calendar", label: t("nav_calendar") },
    ...(ctx.can("editor") ? [{ href: "/compose", icon: "plus", label: t("nav_compose") }] : []),
    { href: "/plan", icon: "edit", label: t("nav_plan") },
    { href: "/overview", icon: "activity", label: t("nav_overview") },
    { href: "/facts", icon: "alert", label: t("nav_facts") },
    { href: "/activity", icon: "clock", label: t("nav_activity") },
    { href: "/team", icon: "team", label: t("nav_team") },
    { href: "/settings", icon: "settings", label: t("nav_settings") },
  ];
  const tab = (h: string) => items.find((i) => i.href === h)!;
  const roleLabel = t(`r_${user.role}` as "r_admin");
  return (
    <div className="shell">
      <aside className="rail" aria-label={t("appName")}>
        <Link href="/" className="brand"><img src="/brand/01-cutout.png" alt="" /><span><b>{t("appName")}</b><small>{t("appSub")}</small></span></Link>
        <NavLinks items={items} />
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
        <Link href="/settings" className="icon-btn" aria-label={t("nav_settings")}><Icon name="settings" /></Link>
      </header>
      <main className="main">{children}</main>
      <TabBar items={[tab("/"), tab("/inbox"), ...(ctx.can("editor") ? [{ ...tab("/compose"), fab: true }] : []), tab("/calendar"), { href: "/more", icon: "settings", label: t("nav_more") }]} />
    </div>
  );
}
