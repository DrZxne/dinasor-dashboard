import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { CalendarBoard, PostThumb, type CalPost } from "@/components/CalendarBoard";
import { CalNotes } from "@/components/CalNotes";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listPostsBetween } from "@/lib/repo";
import { notesBetween } from "@/lib/publishing";
import { getMedia } from "@/lib/media";
import { fmt, fmtTime, riyadhDay, riyadhToIso } from "@/lib/i18n";

export const dynamic = "force-dynamic";
const addDays = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** Saudi weeks start on Sunday. */
const weekStart = (day: string) => addDays(day, -new Date(`${day}T12:00:00Z`).getUTCDay());
const valid = (d?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d ?? "") ? d! : null);
const PL: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", x: "X", snapchat: "Snapchat" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; d?: string; day?: string; net?: string }> }) {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const sp = await searchParams;
  const view = sp.view === "month" ? "month" : sp.view === "list" ? "list" : "week";
  const net = sp.net && sp.net in PL ? sp.net : undefined;
  const today = riyadhDay(new Date());
  const anchor = valid(sp.d) ?? today;
  const { db } = runtime();
  let days: string[], prev: string, next: string, title: string;
  if (view === "week") {
    const s = weekStart(anchor);
    days = Array.from({ length: 7 }, (_, i) => addDays(s, i));
    prev = addDays(s, -7); next = addDays(s, 7);
    const sameMonth = days[0].slice(0, 7) === days[6].slice(0, 7);
    title = sameMonth ? fmt(lang, `${days[0]}T12:00:00Z`, { month: "long", year: "numeric" })
      : `${fmt(lang, `${days[0]}T12:00:00Z`, { month: "short" })} – ${fmt(lang, `${days[6]}T12:00:00Z`, { month: "short", year: "numeric" })}`;
  } else if (view === "list") {
    days = Array.from({ length: 30 }, (_, i) => addDays(anchor, i));
    prev = addDays(anchor, -30); next = addDays(anchor, 30);
    title = `${fmt(lang, `${days[0]}T12:00:00Z`, { day: "numeric", month: "short" })} – ${fmt(lang, `${days[29]}T12:00:00Z`, { day: "numeric", month: "short", year: "numeric" })}`;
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
  const raw = listPostsBetween(db, riyadhToIso(days[0], "00:00"), riyadhToIso(days[days.length - 1], "23:59"));
  const all: CalPost[] = raw.map((p) => ({
    id: p.id, kind: p.kind, status: p.status, caption: p.caption, scheduledAt: p.scheduledAt, version: p.version, day: riyadhDay(p.scheduledAt),
    targets: p.targets.map((x) => ({ platform: x.platform, status: x.status })),
    thumb: (() => { const m = p.mediaIds[0] ? getMedia(db, p.mediaIds[0]) : null; return m ? { id: m.id, video: m.mime.startsWith("video/") } : null; })(),
  }));
  // Platform filter: only posts going to that platform (counts are for the period on screen).
  const posts = net ? all.filter((p) => p.targets.some((x) => x.platform === net)) : all;
  const countFor = (n: string) => all.filter((p) => p.targets.some((x) => x.platform === n)).length;
  const notes = notesBetween(db, days[0], days[days.length - 1]);
  const campaignOf = new Map((db.prepare("SELECT p.id, c.name, c.color FROM posts p JOIN campaigns c ON c.id=p.campaign_id WHERE p.scheduled_at>=? AND p.scheduled_at<=?")
    .all(riyadhToIso(days[0], "00:00"), riyadhToIso(days[days.length - 1], "23:59")) as { id: string; name: string; color: string }[]).map((r) => [r.id, r]));
  const dayLabels = days.map((d) => ({ day: d, dow: fmt(lang, `${d}T12:00:00Z`, { weekday: "short" }), num: fmt(lang, `${d}T12:00:00Z`, { day: "numeric" }), long: fmt(lang, `${d}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" }) }));
  const q = (v: string, d: string, n: string | undefined = net) => `/calendar?view=${v}&d=${d}${n ? `&net=${n}` : ""}`;
  const byDay = days.map((d) => ({ d, posts: posts.filter((p) => p.day === d).sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)), notes: notes.filter((n) => n.day === d) })).filter((x) => x.posts.length || x.notes.length);
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{title}</h1>{ctx.can("editor") && view !== "list" && <p>{t("drag_hint")}</p>}</div>
        <div className="cal-tools">
          <Segmented label={t("nav_calendar")} items={[{ label: t("week"), href: q("week", anchor), active: view === "week" }, { label: t("month"), href: q("month", anchor), active: view === "month" }, { label: L("قائمة", "List"), href: q("list", view === "list" ? anchor : today), active: view === "list" }]} />
          <nav className="cal-nav">
            <Link href={q(view, prev)} aria-label={t("prev")} scroll={false}><Icon name="chevron" size="sm" className="back" /></Link>
            <Link href={q(view, today)} scroll={false}>{lang === "ar" ? "اليوم" : "Today"}</Link>
            <Link href={q(view, next)} aria-label={t("next")} scroll={false}><Icon name="chevron" size="sm" className="flip" /></Link>
          </nav>
          {ctx.can("editor") && <Link className="btn primary hide-phone" href={`/compose?d=${selected}`}><Icon name="plus" size="sm" />{t("nav_compose")}</Link>}
        </div>
      </div>
      <nav className="plat-filter" aria-label={L("المنصة", "Platform")}>
        <Link href={q(view, anchor, "")} scroll={false} aria-current={!net ? "true" : undefined}>{L("الكل", "All")}<span className="num">{all.length}</span></Link>
        {(["instagram", "tiktok", "snapchat", "x"] as const).map((n) => (
          <Link key={n} href={q(view, anchor, n)} scroll={false} aria-current={net === n ? "true" : undefined} aria-label={PL[n]} title={PL[n]}>
            <Icon name={n} size="sm" /><span className="nl">{PL[n]}</span><span className="num">{countFor(n)}</span>
          </Link>
        ))}
      </nav>
      <CalNotes notes={view === "list" ? [] : notes} lang={lang} canEdit={ctx.can("editor")} defaultDay={selected} />
      {view === "list" ? (
        byDay.length === 0 ? <p className="empty-line">{net ? L(`لا منشورات على ${PL[net]} في هذه الفترة`, `Nothing scheduled on ${PL[net]} in this period`) : L("لا منشورات في هذه الفترة", "Nothing scheduled in this period")}</p> : (
          <div className="qlist">
            {byDay.map(({ d, posts: ps, notes: ns }) => (
              <section key={d} className="qday">
                <h2 className={d === today ? "today" : undefined}>{fmt(lang, `${d}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" })}{d === today && <span className="chip pending">{L("اليوم", "Today")}</span>}</h2>
                {ns.map((n) => <p key={n.id} className="qnote"><Icon name="note" size="sm" /><span dir="auto">{n.text}</span></p>)}
                {ps.map((p) => {
                  const c = campaignOf.get(p.id);
                  return (
                    <Link key={p.id} href={`/posts/${p.id}`} className={`qrow k-${p.kind}`}>
                      <span className="qtime num">{fmtTime(lang, p.scheduledAt)}</span>
                      <PostThumb thumb={p.thumb} />
                      <span className="qkind"><i />{t(`k_${p.kind}` as "k_post")}</span>
                      <span className="qcap" dir="auto">{p.caption.split("— script —")[0].trim() || L("(بدون نص)", "(no caption)")}</span>
                      <span className="qmeta">
                        {c && <span className="chip" style={{ ["--c" as string]: c.color }}><span className="cdot" />{c.name}</span>}
                        {p.targets.map((x) => <Icon key={x.platform} name={x.platform} size="sm" label={PL[x.platform]} />)}
                        <span className={`chip ${p.status === "published" ? "published" : p.status === "failed" || p.status === "missed" ? "failed" : p.status === "draft" ? "" : "pending"}`}>{t(`s_${p.status}` as "s_draft")}</span>
                      </span>
                    </Link>
                  );
                })}
              </section>
            ))}
          </div>
        )
      ) : <CalendarBoard view={view} days={dayLabels} posts={posts} today={today} month={anchor.slice(0, 7)} selected={selected} anchor={anchor} net={net} lang={lang} canEdit={ctx.can("editor")} />}
    </Shell>
  );
}
