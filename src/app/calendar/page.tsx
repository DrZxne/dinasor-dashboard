import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { CalendarBoard, type CalPost } from "@/components/CalendarBoard";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listPostsBetween } from "@/lib/repo";
import { fmt, riyadhDay, riyadhToIso } from "@/lib/i18n";

export const dynamic = "force-dynamic";
const addDays = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Saudi weeks start on Sunday. */
const weekStart = (day: string) => addDays(day, -new Date(`${day}T12:00:00Z`).getUTCDay());
const valid = (d?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d ?? "") ? d! : null);

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; d?: string; day?: string }> }) {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const sp = await searchParams;
  const view = sp.view === "month" ? "month" : "week";
  const today = riyadhDay(new Date());
  const anchor = valid(sp.d) ?? today;
  let days: string[], prev: string, next: string, title: string;
  if (view === "week") {
    const s = weekStart(anchor);
    days = Array.from({ length: 7 }, (_, i) => addDays(s, i));
    prev = addDays(s, -7); next = addDays(s, 7);
    const sameMonth = days[0].slice(0, 7) === days[6].slice(0, 7);
    title = sameMonth ? fmt(lang, `${days[0]}T12:00:00Z`, { month: "long", year: "numeric" })
      : `${fmt(lang, `${days[0]}T12:00:00Z`, { month: "short" })} – ${fmt(lang, `${days[6]}T12:00:00Z`, { month: "short", year: "numeric" })}`;
  } else {
    const first = `${anchor.slice(0, 7)}-01`;
    const s = weekStart(first);
    days = Array.from({ length: 42 }, (_, i) => addDays(s, i));
    const nm = new Date(`${first}T12:00:00Z`); nm.setUTCMonth(nm.getUTCMonth() + 1);
    const pm = new Date(`${first}T12:00:00Z`); pm.setUTCMonth(pm.getUTCMonth() - 1);
    prev = pm.toISOString().slice(0, 10); next = nm.toISOString().slice(0, 10);
    title = fmt(lang, `${first}T12:00:00Z`, { month: "long", year: "numeric" });
  }
  const selected = valid(sp.day) && days.includes(sp.day!) ? sp.day! : days.includes(today) ? today : days[0];
  const posts: CalPost[] = listPostsBetween(runtime().db, riyadhToIso(days[0], "00:00"), riyadhToIso(days[days.length - 1], "23:59")).map((p) => ({
    id: p.id, kind: p.kind, status: p.status, caption: p.caption, scheduledAt: p.scheduledAt, version: p.version, day: riyadhDay(p.scheduledAt),
    targets: p.targets.map((x) => ({ platform: x.platform, status: x.status })),
  }));
  const dayLabels = days.map((d) => ({ day: d, dow: fmt(lang, `${d}T12:00:00Z`, { weekday: "short" }), num: fmt(lang, `${d}T12:00:00Z`, { day: "numeric" }), long: fmt(lang, `${d}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" }) }));
  const q = (v: string, d: string) => `/calendar?view=${v}&d=${d}`;
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{title}</h1>{ctx.can("editor") && <p>{t("drag_hint")}</p>}</div>
        <div className="cal-tools">
          <Segmented label={t("nav_calendar")} items={[{ label: t("week"), href: q("week", anchor), active: view === "week" }, { label: t("month"), href: q("month", anchor), active: view === "month" }]} />
          <nav className="cal-nav">
            <Link href={q(view, prev)} aria-label={t("prev")} scroll={false}><Icon name="chevron" size="sm" className="back" /></Link>
            <Link href={q(view, today)} scroll={false}>{lang === "ar" ? "اليوم" : "Today"}</Link>
            <Link href={q(view, next)} aria-label={t("next")} scroll={false}><Icon name="chevron" size="sm" className="flip" /></Link>
          </nav>
          {ctx.can("editor") && <Link className="btn primary hide-phone" href={`/compose?d=${selected}`}><Icon name="plus" size="sm" />{t("nav_compose")}</Link>}
        </div>
      </div>
      <CalendarBoard view={view} days={dayLabels} posts={posts} today={today} month={anchor.slice(0, 7)} selected={selected} anchor={anchor} lang={lang} canEdit={ctx.can("editor")} />
    </Shell>
  );
}
