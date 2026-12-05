import Link from "next/link";
import { Icon } from "./Icon";
import { NavLinks, TabBar, type NavGroup, type Item, type NavCustom } from "./Nav";
import { PrefsSwitch } from "./PrefsSwitch";
import type { PageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { shownNets, NET_LABEL } from "@/lib/platform";
import { NAV_PAGES, DEFAULT_PINS, getPins, getMore, unusedPages, type NavPage } from "@/lib/navprefs";

export function Shell({ ctx, children }: { ctx: PageCtx; children: React.ReactNode }) {
  const { t, user } = ctx;
  const { db } = runtime();
  const nets = shownNets(db, ctx.lines);
  const L = (ar: string, en: string) => (ctx.lang === "ar" ? ar : en);
  const STATE = { on: "st_on_time", stopped: "st_stopped", off: "st_off", hand: "st_hand" } as const;
  const line = (n: string) => ctx.lines.find((l) => l.platform === n);
  // Your pinned pages up front (Home, messages, calendar, overview unless you changed them), each platform, the rest folded under "More".
  const pins = getPins(db, user.id);
  const unused = unusedPages(db);
  const counts: Record<string, number> = { "/": ctx.needsCount, "/inbox": ctx.inboxCount, "/tasks": ctx.tasksCount };
  const item = (p: NavPage): Item => ({ href: p.href, icon: p.icon, label: t(p.key as "nav_today"), count: counts[p.href], also: p.also });
  const groups: NavGroup[] = [
    { sort: "top", items: pins.flatMap((h) => NAV_PAGES.filter((p) => p.href === h)).map(item) },
    { label: L("المنصات", "Platforms"), items: nets.map((n) => {
      const l = line(n);
      return { href: `/platforms/${n}`, icon: n, label: NET_LABEL[n], state: l?.state, hint: l ? t(STATE[l.state]) : undefined };
    }) },
    { label: t("nav_more"), fold: true, sort: "more", items: getMore(db, user.id, pins).filter((h) => !unused.includes(h)).flatMap((h) => NAV_PAGES.filter((p) => p.href === h)).map(item) },
  ];
  const custom: NavCustom = { pages: NAV_PAGES.map((p) => ({ href: p.href, icon: p.icon, label: t(p.key as "nav_today") })), pins, defaults: DEFAULT_PINS, lang: ctx.lang };
  const all = groups.flatMap((g) => g.items);
  const tab = (h: string) => all.find((i) => i.href === h) ?? item(NAV_PAGES.find((p) => p.href === h)!);
  const roleLabel = t(`r_${user.role}` as "r_admin");
  return (
    <div className="shell">
      <aside className="rail" aria-label={t("appName")}>
        <Link href="/" className="brand"><img src="/brand/01-cutout.png" alt="" /><span><b>{t("appName")}</b><small>{t("appSub")}</small></span></Link>
        {ctx.can("editor") && <Link href="/compose" className="btn primary compose-btn"><Icon name="plus" size="sm" />{t("nav_compose")}</Link>}
        <NavLinks groups={groups} custom={custom} />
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
