import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { NavPick } from "@/components/Pick";
import { LineChart } from "@/components/LineChart";
import { SmartInbox } from "@/components/SmartInbox";
import { PostThumb } from "@/components/CalendarBoard";
import { RangePicker } from "@/components/DatePicker";
import { igLikesOk } from "@/lib/connect";
import { pageCtx } from "@/lib/page";
import { services } from "@/lib/services";
import { periodStats, type Totals } from "@/lib/insights";
import { periodReach, periodDays } from "@/lib/account-daily";
import { followerTrend, postTable, type PostSort } from "@/lib/reports";
import { inboxStream, inboxCounts, listSaved, activeReplies } from "@/lib/engage";
import { listUsers } from "@/lib/users";
import { getWaAccount, chatModes, waSettings } from "@/lib/whatsapp";
import { getMedia } from "@/lib/media";
import { listPostsBetween, type Platform } from "@/lib/repo";
import { fmt, fmtTime, riyadhDay } from "@/lib/i18n";
import { parseRange, PRESETS, fmtDay } from "@/lib/range";
import { NET_LABEL, isNet, HAS_INBOX, HAS_STATS, viewsByDay, profileViews, profileUrl, type Net } from "@/lib/platform";

export const dynamic = "force-dynamic";
type Tab = "overview" | "posts" | "messages" | "scheduled";
type SP = { tab?: string; p?: string; from?: string; to?: string; sort?: string; n?: string; st?: string; type?: string; id?: string };
const SORTS: PostSort[] = ["date", "views", "likes", "comments", "shares"];
const PAGE = 60;
const nf = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const n = (v: number) => (v >= 100_000 ? compact.format(v) : nf.format(v));

/** Everything about one platform: its numbers, every post, its comments and DMs, and what's scheduled for it. */
export default async function PlatformPage({ params, searchParams }: { params: Promise<{ net: string }>; searchParams: Promise<SP> }) {
  const { net: raw } = await params;
  if (!isNet(raw)) notFound();
  const net: Net = raw;
  const ctx = await pageCtx();
  const { t, lang, user } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const sp = await searchParams;
  const { db, z } = services();
  const name = NET_LABEL[net];
  const inbox = HAS_INBOX.includes(net), stats = HAS_STATS.includes(net);
  const tabs: Tab[] = net === "whatsapp" ? ["messages"] : ["overview", "posts", ...(inbox ? ["messages" as const] : []), "scheduled"];
  const tab: Tab = tabs.includes(sp.tab as Tab) ? (sp.tab as Tab) : tabs[0];
  const base = `/platforms/${net}`;
  const plat = net as Platform;

  // Header: handle, followers, connection.
  const line = ctx.lines.find((l) => l.platform === net);
  const wa = net === "whatsapp" ? getWaAccount(db) : null;
  const handle = line?.handle ?? null;
  const url = profileUrl(net, handle);
  const state = net === "whatsapp" ? (wa ? "on" : "off") : line?.state ?? "off";
  const stateLabel = { on: L("متصل", "Connected"), stopped: L("يحتاج إعادة ربط", "Needs reconnecting"), hand: L("النشر يدويًا", "Posted by hand"), off: L("غير متصل", "Not connected") }[state];
  const followers = (db.prepare("SELECT followers FROM metrics_daily WHERE platform=? AND followers IS NOT NULL ORDER BY day DESC LIMIT 1").get(net) as { followers: number } | undefined)?.followers ?? null;

  // Counts for the tab labels.
  const postCount = (db.prepare("SELECT COUNT(*) c FROM library WHERE platform=?").get(net) as { c: number }).c;
  const openCount = inbox ? (inboxCounts(db, user.id) as Record<string, number>)[net] ?? 0 : 0;
  const nowIso = new Date().toISOString();
  const upcoming = net === "whatsapp" ? [] : listPostsBetween(db, nowIso, new Date(Date.now() + 90 * 864e5).toISOString()).filter((p) => p.targets.some((x) => x.platform === net));
  const tabLabel: Record<Tab, string> = {
    overview: L("نظرة عامة", "Overview"),
    posts: `${L("المنشورات", "Posts")}${postCount ? ` · ${nf.format(postCount)}` : ""}`,
    messages: `${L("الرسائل", "Messages")}${openCount ? ` · ${openCount}` : ""}`,
    scheduled: `${L("المجدول", "Scheduled")}${upcoming.length ? ` · ${upcoming.length}` : ""}`,
  };

  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div className="pf-title">
          <span className={`pf-badge k-${net}`}><Icon name={net} /></span>
          <div>
            <h1>{name}</h1>
            <p>
              {handle && <span dir="ltr">@{handle.replace(/^@/, "")}</span>}
              {followers !== null && <span className="num">{nf.format(followers)} {t("followers")}</span>}
              <span className={`pf-state ${state}`}>{stateLabel}</span>
            </p>
          </div>
        </div>
        <div className="ov-controls">
          {url && <a className="btn" href={url} target="_blank" rel="noreferrer"><Icon name="link" size="sm" />{L(`افتح في ${name}`, `Open in ${name}`)}</a>}
          {state !== "on" && state !== "hand" && ctx.can("admin") && <Link className="btn" href="/settings"><Icon name="settings" size="sm" />{L("الربط", "Connect")}</Link>}
        </div>
      </div>
      {tabs.length > 1 && (
        <nav className="pf-tabs" aria-label={name}>
          {tabs.map((k) => <Link key={k} href={`${base}?tab=${k}`} scroll={false} aria-current={tab === k ? "page" : undefined}>{tabLabel[k]}</Link>)}
        </nav>
      )}
      {tab === "overview" && <Overview />}
      {tab === "posts" && <Posts />}
      {tab === "messages" && <Messages />}
      {tab === "scheduled" && <Scheduled />}
    </Shell>
  );

  /* ---------- Overview: the numbers for a period ---------- */
  async function Overview() {
    const range = parseRange(sp, 30);
    const s = periodStats(db, range.days, range.now);
    const row = s.platforms.find((r) => r.platform === net);
    const prev = s.previousBy[net] ?? null;
    const pd = periodDays(range.days, range.now);
    const reach = net === "instagram" ? await periodReach(db, z, pd.from, pd.to) : null;
    const pviews = net === "tiktok" ? profileViews(db, net, pd.from, pd.to) : null;
    const presetName = (d: number) => (lang === "ar" ? { 7: "٧ أيام", 30: "٣٠ يومًا", 90: "٩٠ يومًا", 365: "سنة" } : { 7: "7 days", 30: "30 days", 90: "90 days", 365: "1 year" })[d as 7];
    const ov = `${base}?tab=overview`;
    const change = (m: keyof Totals) => {
      if (!row || !prev || !prev[m]) return null;
      const pct = Math.round(((row[m] - prev[m]) / prev[m]) * 100);
      return { text: pct >= 300 ? `▲ ×${(row[m] / prev[m]).toFixed(1)}` : `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct)}%`, up: pct >= 0 };
    };
    const tile = (label: string, value: number | null, c: { text: string; up: boolean } | null, title?: string, sub?: string) => (
      <div className="metric static" title={title}>
        <span>{label}</span><b className="num">{value === null ? "—" : n(value)}</b>
        <em className={c ? (c.up ? "up" : "down") : sub ? "muted" : undefined}>{c?.text ?? sub ?? " "}</em>
      </div>
    );
    const vd = stats ? viewsByDay(db, net, pd.from, pd.to) : null;
    const fol = followerTrend(db, range.days, range.now);
    const fs = fol.series.find((x) => x.key === net);
    const labels = (days: string[]) => days.map((d) => fmt(lang, `${d}T12:00:00Z`, { day: "numeric", month: "short" }));
    const latest = postTable(db, 3650, "date", plat).slice(0, 8);
    const fc = row?.followersChange ?? null;
    return (
      <>
        <div className="pf-controls">
          <Segmented label={L("الفترة", "Period")} items={PRESETS.map((d) => ({ label: presetName(d), href: `${ov}&p=${d}`, active: !range.custom && range.days === d }))} />
          <RangePicker lang={lang} base={ov} from={range.custom ? range.from : undefined} to={range.custom ? range.to : undefined} active={range.custom} />
        </div>
        {!row && !stats ? (
          <section className="panel pf-empty">
            <img src="/brand/06-thinking.png" alt="" />
            <div>
              <h2>{L(`${name} لا يشارك أرقامه مع اللوحة`, `${name} doesn't share its numbers with the dashboard`)}</h2>
              <p className="muted">{net === "snapchat"
                ? L("شوف الأرقام في تطبيق سناب شات (الملف الشخصي ← الإحصاءات). هنا تجد ما جدولناه ونشرناه.", "Check them in the Snapchat app (Profile → Insights). Here you'll find what we scheduled and posted.")
                : L("تظهر الأرقام هنا بعد ربط الحساب ونشر أول منشور.", "Numbers show up here once the account is connected and has posts.")}</p>
            </div>
          </section>
        ) : (
          <>
            <div className="metrics m6">
              {tile(stats ? L("مشاهدات المنشورات", "Post views") : L("مشاهدات منشورات الفترة", "Views on posts"), row?.views ?? 0, change("views"))}
              {net === "instagram" && tile(L("الوصول", "People reached"), reach, null, L("عدد الحسابات المختلفة التي شاهدت محتواك", "Different accounts that saw your content"), reach === null && range.days > 90 ? L("حتى ٩٠ يومًا", "up to 90 days") : L("حسابات مختلفة", "different accounts"))}
              {net === "tiktok" && tile(L("زيارات الحساب", "Profile views"), pviews, null, undefined, L("من تيك توك", "from TikTok"))}
              {tile(t("followers"), followers, fc === null ? null : { text: `${fc >= 0 ? "+" : ""}${nf.format(fc)}`, up: fc >= 0 })}
              {tile(t("likes"), row?.likes ?? 0, change("likes"))}
              {tile(t("comments"), row?.comments ?? 0, change("comments"))}
              {tile(t("shares"), row?.shares ?? 0, change("shares"))}
            </div>
            <details className="views-note"><summary>{L("كيف نحسب هذه الأرقام", "How these numbers are counted")}</summary><p>
              {stats && row?.viewsFrom === "account"
                ? L(`مشاهدات المنشورات: كل مشاهدة وصلت للحساب في هذه الفترة، ومنها المنشورات القديمة، كما يحسبها ${name}`, `Post views: every view the account got in this period, old posts included, as ${name} counts them`)
                : L("المشاهدات هنا لمنشورات نُشرت في هذه الفترة؛ أرقام الحساب اليومية لا تغطيها بعد", "Views here are for posts published in this period; the account's daily figures don't cover it yet")}
              {stats && s.viewsUpTo ? L(` (حتى ${fmtDay(lang, s.viewsUpTo, { day: "numeric", month: "short" })}). `, ` (up to ${fmtDay(lang, s.viewsUpTo, { day: "numeric", month: "short" })}). `) : ". "}
              {L(`الإعجابات والتعليقات والمشاركات لـ ${nf.format(row?.posts ?? 0)} منشور نُشر في الفترة.`, `Likes, comments and shares are for the ${nf.format(row?.posts ?? 0)} posts published in the period.`)}
            </p></details>
            <div className="pf-charts">
              {vd && (
                <section className="panel">
                  <h2>{L("المشاهدات يوميًا", "Views per day")}</h2>
                  <LineChart labels={labels(vd.days)} series={[{ key: net, label: L("مشاهدات", "Views"), values: vd.values, className: `k-${net}` }]} empty={L("تُجمع الأرقام كل ساعة", "Numbers are collected hourly")} />
                </section>
              )}
              {fs && fs.values.some((v) => Number.isFinite(v)) && (
                <section className="panel">
                  <h2>{t("followers")}</h2>
                  <LineChart zero={false} labels={labels(fol.days)} series={[{ key: net, label: t("followers"), values: fs.values, className: `k-${net}` }]} empty="—" />
                </section>
              )}
            </div>
          </>
        )}
        {latest.length > 0 && (
          <section style={{ marginTop: 22 }}>
            <div className="section-title"><h2>{L("آخر المنشورات", "Latest posts")}</h2><Link className="btn sm" href={`${base}?tab=posts`}>{L(`كل المنشورات (${nf.format(postCount)})`, `All ${nf.format(postCount)} posts`)}</Link></div>
            <PostGrid rows={latest} />
          </section>
        )}
      </>
    );
  }

  /* ---------- Posts: every post we have for this platform ---------- */
  function Posts() {
    const sort: PostSort = SORTS.includes(sp.sort as PostSort) ? (sp.sort as PostSort) : "date";
    const all = postTable(db, 3650, sort, plat);
    const limit = Math.max(PAGE, Math.min(5000, Number(sp.n) || PAGE));
    const sortLabel: Record<string, string> = { date: L("الأحدث", "Newest"), views: L("الأكثر مشاهدة", "Most views"), likes: L("الأكثر إعجابًا", "Most likes"), comments: L("الأكثر تعليقًا", "Most comments"), shares: L("الأكثر مشاركة", "Most shares") };
    const totals = all.reduce((a, p) => ({ views: a.views + p.views, likes: a.likes + p.likes }), { views: 0, likes: 0 });
    return (
      <>
        <div className="pf-controls">
          <NavPick icon="filter" label={L("الترتيب", "Sort")} items={SORTS.map((k) => ({ label: sortLabel[k], href: `${base}?tab=posts&sort=${k}`, active: sort === k }))} />
          {all.length > 0 && <span className="muted small num">{L(`${nf.format(all.length)} منشور · ${n(totals.views)} مشاهدة · ${n(totals.likes)} إعجاب`, `${nf.format(all.length)} posts · ${n(totals.views)} views · ${n(totals.likes)} likes`)}</span>}
        </div>
        {all.length === 0 ? <p className="empty-line">{net === "snapchat" || net === "x"
          ? L(`لا منشورات من ${name} في اللوحة بعد`, `No ${name} posts in the dashboard yet`)
          : L("لا منشورات بعد. تُجلب المنشورات كل ساعة.", "No posts yet. Posts are fetched every hour.")}</p> : <PostGrid rows={all.slice(0, limit)} />}
        {all.length > limit && <p className="pf-more"><Link className="btn" href={`${base}?tab=posts&sort=${sort}&n=${limit + PAGE}`} scroll={false}>{L(`عرض المزيد (${nf.format(all.length - limit)} باقي)`, `Show more (${nf.format(all.length - limit)} left)`)}</Link></p>}
      </>
    );
  }

  function PostGrid({ rows }: { rows: ReturnType<typeof postTable> }) {
    return (
      <div className="thumbs pf-posts">
        {rows.map((p) => {
          const video = /video|reel/i.test(p.mediaType ?? "");
          return (
            <a key={p.id} className="thumb" href={p.permalink ?? "#"} target="_blank" rel="noreferrer" title={p.caption}>
              <span className="tframe">
                {p.thumbnail ? <img src={p.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="tph"><img src="/brand/mascot.png" alt="" /></span>}
                <span className="tplat"><Icon name={video ? "play" : "image"} size="sm" /></span>
                <span className="tstat num"><span>▶ {n(p.views)}</span><span>♥ {n(p.likes)}</span></span>
              </span>
              <span className="tcap" dir="auto">{p.caption || "—"}</span>
              <span className="tmeta num">
                {p.publishedAt && <span>{fmt(lang, p.publishedAt, { day: "numeric", month: "short", year: "2-digit" })}</span>}
                <span title={t("comments")}><Icon name="inbox" size="sm" />{n(p.comments)}</span>
                <span title={t("shares")}><Icon name="share" size="sm" />{n(p.shares)}</span>
              </span>
            </a>
          );
        })}
      </div>
    );
  }

  /* ---------- Comments and DMs: the Smart Inbox for this platform only ---------- */
  function Messages() {
    const st = sp.st === "all" ? "all" : sp.st === "done" ? "done" : "open";
    const type = net !== "whatsapp" && (sp.type === "comment" || sp.type === "dm") ? sp.type : undefined;
    const items = inboxStream(db, { net: net as "instagram" | "tiktok" | "whatsapp", st, type, id: sp.id || undefined }, user.id);
    const users = listUsers(db).filter((u) => u.status === "active").map((u) => ({ id: u.id, name: u.name }));
    const q = (patch: Record<string, string | undefined>) => {
      const next = { tab: "messages", st: st === "open" ? undefined : st, type, ...patch };
      return `${base}?${Object.entries(next).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("&")}`;
    };
    return (
      <>
        <div className="pf-controls">
          <Segmented label={L("الحالة", "Status")} items={[{ label: L("مفتوحة", "Open"), href: q({ st: undefined }), active: st === "open" }, { label: L("مكتملة", "Completed"), href: q({ st: "done" }), active: st === "done" }, { label: L("الكل", "All"), href: q({ st: "all" }), active: st === "all" }]} />
          {net !== "whatsapp" && <Segmented label={L("النوع", "Type")} items={[{ label: L("الكل", "All"), href: q({ type: undefined }), active: !type }, { label: L("تعليقات", "Comments"), href: q({ type: "comment" }), active: type === "comment" }, { label: L("رسائل", "DMs"), href: q({ type: "dm" }), active: type === "dm" }]} />}
          {net === "whatsapp" && !wa && <span className="muted small">{L("واتساب غير متصل بعد: الإعدادات ← واتساب", "WhatsApp isn't connected yet: Settings → WhatsApp")}</span>}
        </div>
        <SmartInbox lang={lang} canEdit={ctx.can("editor")} me={user.id} users={users} saved={listSaved(db)} replying={activeReplies(db)}
          items={items.map((i) => ({ ...i }))} waBot={waSettings(db).bot} igLikes={igLikesOk(db)} initial={sp.id}
          modes={chatModes(db, items.filter((i) => i.platform === "whatsapp" && i.conversationId).map((i) => i.conversationId!))} />
      </>
    );
  }

  /* ---------- Scheduled: what's coming up on this platform ---------- */
  function Scheduled() {
    const today = riyadhDay(new Date());
    const byDay = new Map<string, typeof upcoming>();
    for (const p of upcoming) { const d = riyadhDay(p.scheduledAt); byDay.set(d, [...(byDay.get(d) ?? []), p]); }
    return (
      <>
        <div className="pf-controls">
          <span className="muted small">{L("المنشورات القادمة خلال ٩٠ يومًا", "Posts coming up in the next 90 days")}</span>
          <Link className="btn sm" href={`/calendar?view=month&net=${net}`}><Icon name="calendar" size="sm" />{t("nav_calendar")}</Link>
          {ctx.can("editor") && <Link className="btn sm primary" href="/compose"><Icon name="plus" size="sm" />{t("nav_compose")}</Link>}
        </div>
        {upcoming.length === 0 ? <p className="empty-line">{L(`لا شيء مجدول على ${name}`, `Nothing scheduled on ${name}`)}</p> : (
          <div className="qlist">
            {[...byDay].map(([d, ps]) => (
              <section key={d} className="qday">
                <h2 className={d === today ? "today" : undefined}>{fmt(lang, `${d}T12:00:00Z`, { weekday: "long", day: "numeric", month: "long" })}</h2>
                {ps.map((p) => {
                  const m = p.mediaIds[0] ? getMedia(db, p.mediaIds[0]) : null;
                  const target = p.targets.find((x) => x.platform === net);
                  return (
                    <Link key={p.id} href={`/posts/${p.id}`} className={`qrow k-${p.kind}`}>
                      <span className="qtime num">{fmtTime(lang, p.scheduledAt)}</span>
                      <PostThumb thumb={m ? { id: m.id, video: m.mime.startsWith("video/") } : null} />
                      <span className="qkind"><i />{t(`k_${p.kind}` as "k_post")}</span>
                      <span className="qcap" dir="auto">{p.caption.split("— script —")[0].trim() || L("(بدون نص)", "(no caption)")}</span>
                      <span className="qmeta"><span className={`chip ${p.status === "draft" ? "" : target?.status === "manual" ? "failed" : "pending"}`}>{target?.status === "manual" ? L("يدويًا", "By hand") : t(`s_${p.status}` as "s_draft")}</span></span>
                    </Link>
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </>
    );
  }
}
