import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { LineStatus } from "@/components/LineStatus";
import { TicketActions } from "@/components/TicketActions";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { needsYou, listPostsBetween, type NeedsYou, type Post } from "@/lib/repo";
import { fmt, fmtTime, riyadhDay, riyadhToIso, type translator } from "@/lib/i18n";
import { home } from "@/lib/home";

const nf = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const n = (v: number) => (v >= 100_000 ? compact.format(v) : nf.format(v));
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${nf.format(Math.abs(v))}`;

export const dynamic = "force-dynamic";
const VISIBLE = 4;

type T = ReturnType<typeof translator>;
const TICKET_ICON: Record<NeedsYou["kind"], string> = { approve: "check", manual: "share", failed: "alert", missed: "clock", reconnect: "link" };

function ticketText(n: NeedsYou, t: T, lang: "ar" | "en"): { what: string; detail: string } {
  if (n.kind === "reconnect") return { what: `${t("t_reconnect")} · ${PLATFORM_LABEL[n.platform]}`, detail: t("a_fix") };
  const p = n.post;
  const when = `${t(`k_${p.kind}` as "k_post")} · ${fmt(lang, p.scheduledAt, { weekday: "short", day: "numeric", month: "short" })} ${fmtTime(lang, p.scheduledAt)}`;
  const cap = p.caption.trim();
  const d = cap ? `${when} — ${cap}` : when;
  if (n.kind === "approve") return { what: t("t_approve"), detail: d };
  if (n.kind === "manual") return { what: t("t_manual"), detail: d };
  if (n.kind === "failed") return { what: `${t("t_failed")} · ${p.targets.filter((x) => x.status === "failed").map((x) => PLATFORM_LABEL[x.platform]).join("، ")}`, detail: p.targets.find((x) => x.error)?.error ?? when };
  return { what: t("t_missed"), detail: d };
}

function Slot({ p, t, lang, past }: { p: Post; t: T; lang: "ar" | "en"; past: boolean }) {
  return (
    <Link href={`/posts/${p.id}`} className={`slot${past ? " past" : ""}`}>
      <time className="num" dateTime={p.scheduledAt}>{fmtTime(lang, p.scheduledAt)}</time>
      <span>
        <span className="kind">{t(`k_${p.kind}` as "k_post")} · {t(`s_${p.status}` as "s_draft")}</span>
        {p.caption ? <p className="s-cap">{p.caption}</p> : <span style={{ display: "block", height: 8 }} />}
        <span className="chips">
          {p.targets.map((x) => <span key={x.platform} className={`chip ${x.status}`}><span className="dot" />{PLATFORM_LABEL[x.platform]}</span>)}
        </span>
      </span>
    </Link>
  );
}

export default async function Today() {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const { db } = runtime();
  const now = new Date();
  const day = riyadhDay(now);
  const items = needsYou(db);
  const posts = listPostsBetween(db, riyadhToIso(day, "00:00"), riyadhToIso(day, "23:59"));
  const pastCount = posts.filter((p) => p.scheduledAt <= now.toISOString()).length;
  const drafts = items.filter((i) => i.kind === "approve").length;
  const canEdit = ctx.can("editor");
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const h = home(db, ctx.user.id, now);
  const handle = (p: string) => ctx.lines.find((l) => l.platform === p)?.handle;
  const reached = h.accounts.find((a) => a.platform === "instagram")?.reach ?? null;
  const changeText = (c: number | null, since: string | null) =>
    c === null ? L("نبدأ التتبع من اليوم", "Tracking starts today")
      : since ? `${signed(c)} ${L("منذ", "since")} ${fmt(lang, `${since}T12:00:00Z`, { day: "numeric", month: "short" })}` : `${signed(c)} ${L("هذا الأسبوع", "this week")}`;
  const weekTiles: { key: "views" | "likes" | "comments" | "shares"; label: string }[] = [
    { key: "views", label: L("مشاهدات المنشورات", "Post views") }, { key: "likes", label: t("likes") }, { key: "comments", label: t("comments") }, { key: "shares", label: t("shares") },
  ];
  const pct = (k: "views" | "likes" | "comments" | "shares") => {
    const prev = h.week.previous?.[k];
    if (!prev) return null;
    const p = Math.round(((h.week.total[k] - prev) / prev) * 100);
    const amount = p >= 300 ? `×${(h.week.total[k] / prev).toFixed(1)}` : `${Math.abs(p)}%`;
    return { text: `${p >= 0 ? "▲" : "▼"} ${amount}`, up: p >= 0 };
  };

  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div>
          <h1>{fmt(lang, now, { weekday: "long", day: "numeric", month: "long" })}</h1>
          <p>{items.length ? `${t("needs_you")}: ${items.length}` : t("all_clear")}</p>
        </div>
        {canEdit && <Link href="/compose" className="btn primary"><Icon name="plus" />{t("nav_compose")}</Link>}
      </div>

      {h.accounts.length > 0 ? (
        // One compact row per account; a row opens that platform's page.
        <section className="panel acct-list" aria-label={L("الحسابات", "Accounts")}>
          <div className="acct-head" aria-hidden="true"><span /><span>{t("followers")}</span><span>{L("مشاهدات هذا الأسبوع", "Views this week")}</span><Icon name="chevron" size="sm" className="flip" /></div>
          {h.accounts.map((a) => (
            <Link key={a.platform} href={`/platforms/${a.platform}`} className={`acct-row k-${a.platform}`}>
              <span className="acct-name"><span className="acct-ic"><Icon name={a.platform} size="sm" /></span>
                <span>{PLATFORM_LABEL[a.platform]}{handle(a.platform) && <small><bdi dir="ltr">@{handle(a.platform)}</bdi></small>}</span></span>
              <span className="acct-cell"><b className="num">{nf.format(a.followers)}</b><em className={a.change !== null && a.change < 0 ? "down" : "up"}>{changeText(a.change, a.since)}</em></span>
              <span className="acct-cell"><b className="num">{n(a.views)}</b><em className="num">{a.posts} {L("منشور", "posts")}{a.reach !== null ? ` · ${n(a.reach)} ${L("وصول", "reached")}` : ""}</em></span>
              <Icon name="chevron" size="sm" className="flip" />
            </Link>
          ))}
          {h.accounts.length > 1 && (
            <Link href="/overview?p=7" className="acct-row total">
              <span className="acct-name"><span className="acct-ic"><img src="/brand/mascot.png" alt="" /></span><span>{L("الكل", "All accounts")}</span></span>
              <span className="acct-cell"><b className="num">{nf.format(h.total.followers)}</b><em className={h.total.change !== null && h.total.change < 0 ? "down" : "up"}>{changeText(h.total.change, h.total.since)}</em></span>
              <span className="acct-cell"><b className="num">{n(h.total.views)}</b><em className="num">{h.total.posts} {L("منشور", "posts")}</em></span>
              <Icon name="chevron" size="sm" className="flip" />
            </Link>
          )}
        </section>
      ) : (
        <Link href="/settings" className="acct-empty"><Icon name="link" />{L("اربط حساباتك لتظهر أرقامها هنا", "Connect your accounts to see their numbers here")}</Link>
      )}

      {h.accounts.length > 0 && (
        <section className="week" aria-labelledby="week">
          <div className="section-title"><h2 id="week">{L("هذا الأسبوع", "This week")}</h2><small className="muted">{L("مقارنة بالأسبوع الماضي", "vs last week")}</small>
            <Link href="/overview" className="btn quiet sm">{L("كل التقارير", "All reports")}<Icon name="chevron" size="sm" className="flip" /></Link></div>
          <div className="metrics m6">
            {weekTiles.map((w) => {
              const c = pct(w.key);
              return (
                <Link key={w.key} href={`/overview?p=7&m=${w.key}`} className="metric">
                  <span>{w.label}</span><b className="num">{n(h.week.total[w.key])}</b>
                  <em className={c ? (c.up ? "up" : "down") : undefined}>{c?.text ?? " "}</em>
                </Link>
              );
            })}
            <Link href="/platforms/instagram" className="metric">
              <span>{L("الوصول", "People reached")}</span><b className="num">{reached === null ? "—" : n(reached)}</b>
              <em className="muted">{L("إنستغرام", "Instagram")}</em>
            </Link>
            <Link href="/reports?r=posts&p=7" className="metric">
              <span>{L("منشورات", "Posts")}</span><b className="num">{h.week.total.posts}</b>
              <em className="muted">{h.upcoming.length ? L(`${h.upcoming.length} قادمة`, `${h.upcoming.length} coming`) : " "}</em>
            </Link>
          </div>
        </section>
      )}

      <div className="today">
        <section aria-labelledby="needs">
          <div className="section-title">
            <h2 id="needs">{t("needs_you")}</h2>
            {items.length ? <span className="badge num">{items.length}</span> : null}
            {drafts > 0 && canEdit && <Link href="/review" className="btn quiet sm">{t("review_all")}<Icon name="chevron" size="sm" className="flip" /></Link>}
          </div>
          {items.length === 0 && ctx.inboxCount === 0 ? (
            <div className="clear">
              <img src="/brand/05-celebrate.png" alt="" />
              <div><h2>{t("all_clear")}</h2><p>{t("all_clear_sub")}</p></div>
            </div>
          ) : (
            <div className="tickets">
              {ctx.inboxCount > 0 && (
                <article className="ticket approve">
                  <span className="t-ic"><Icon name="send" /></span>
                  <span className="t-what">{t("nav_inbox")} · <span className="num">{ctx.inboxCount}</span></span>
                  <span className="t-detail">{t("inbox_title")}</span>
                  <div className="t-act"><Link href="/inbox" className="btn primary sm">{t("a_open")}</Link></div>
                </article>
              )}
              {items.slice(0, VISIBLE).map((n, i) => {
                const { what, detail } = ticketText(n, t, lang);
                return (
                  <article key={i} className={`ticket ${n.kind}`}>
                    <span className="t-ic"><Icon name={TICKET_ICON[n.kind]} /></span>
                    <span className="t-what">{what}</span>
                    <span className="t-detail">{detail}</span>
                    <TicketActions
                      item={n.kind === "reconnect" ? { kind: "reconnect" } : { kind: n.kind, postId: n.post.id, version: n.post.version, platform: n.kind === "manual" ? n.platform : undefined, mediaId: n.post.mediaIds[0] }}
                      canEdit={canEdit} isAdmin={ctx.can("admin")}
                      labels={{ review: t("a_review"), share: t("a_share"), done: t("a_done"), publish: t("a_publish_now"), fix: t("a_fix"), open: t("a_open"), err: t("err_generic") }}
                    />
                  </article>
                );
              })}
              {items.length > VISIBLE && <p className="muted">+{items.length - VISIBLE} · <Link href="/calendar">{t("more")}</Link></p>}
            </div>
          )}

          {h.tasks.length > 0 && (
            <div className="home-block">
              <div className="section-title"><h2>{L("مهامك", "Your tasks")}</h2><Link href="/tasks" className="btn quiet sm">{t("more")}<Icon name="chevron" size="sm" className="flip" /></Link></div>
              <div className="panel rows">
                {h.tasks.map((k) => (
                  <Link key={k.id} href="/tasks" className="row" style={{ textDecoration: "none", color: "inherit" }}>
                    <span className="r-main"><span className="plat"><Icon name="tasks" size="sm" /></span><span style={{ minWidth: 0 }} dir="auto">{k.title}</span></span>
                    {k.due && <small className={`num ${k.due < day ? "due-late" : "muted"}`}>{fmt(lang, `${k.due}T12:00:00Z`, { day: "numeric", month: "short" })}</small>}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {h.week.top.length > 0 && (
            <div className="home-block">
              <div className="section-title"><h2>{L("الأفضل هذا الأسبوع", "Top this week")}</h2><Link href="/reports?r=posts&p=7&s=views" className="btn quiet sm">{t("more")}<Icon name="chevron" size="sm" className="flip" /></Link></div>
              <div className="thumbs top3">
                {h.week.top.slice(0, 3).map((p) => (
                  <a key={p.id} className="thumb" href={p.permalink ?? "#"} target="_blank" rel="noreferrer">
                    <span className="tframe">
                      {p.thumbnail ? <img src={p.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="tph"><img src="/brand/mascot.png" alt="" /></span>}
                      <span className="tplat"><Icon name={p.platform} size="sm" /></span>
                      <span className="tstat num"><span>▶ {n(p.views)}</span><span>♥ {n(p.likes)}</span></span>
                    </span>
                    <span className="tcap" dir="auto">{p.caption || (p.publishedAt ? fmt(lang, p.publishedAt, { day: "numeric", month: "short" }) : "")}</span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="todayposts" className="stack">
          <div className="section-title"><h2 id="todayposts">{t("today_posts")}</h2></div>
          <div className="timeline">
            {posts.length === 0 && <p className="empty-line">{t("nothing_today")}</p>}
            {posts.slice(0, pastCount).map((p) => <Slot key={p.id} p={p} t={t} lang={lang} past />)}
            {posts.length > 0 && <div className="now" role="presentation"><span className="num">{fmtTime(lang, now.toISOString())}</span></div>}
            {posts.slice(pastCount).map((p) => <Slot key={p.id} p={p} t={t} lang={lang} past={false} />)}
          </div>
          <div className="panel">
            <div className="section-title" style={{ marginBottom: 6 }}><h2>{L("القادم", "Coming up")}</h2><Link href="/calendar?view=list" className="btn quiet sm">{t("nav_calendar")}<Icon name="chevron" size="sm" className="flip" /></Link></div>
            {h.upcoming.length === 0 ? <p className="muted small">{L("لا شيء مجدول في الأيام السبعة القادمة.", "Nothing scheduled for the next 7 days.")}</p> : (
              <div className="rows">
                {h.upcoming.map((p) => (
                  <Link key={p.id} href={`/posts/${p.id}`} className="row up-row" style={{ textDecoration: "none", color: "inherit" }}>
                    <span className="r-main"><span className={`up-when num k-${p.kind}`}><b>{fmt(lang, p.scheduledAt, { weekday: "short" })}</b><small>{fmtTime(lang, p.scheduledAt)}</small></span>
                      <span style={{ minWidth: 0 }}><span className="kind small">{t(`k_${p.kind}` as "k_post")} · {t(`s_${p.status}` as "s_draft")}</span>
                        {p.caption && <span className="up-cap" dir="auto">{p.caption}</span>}</span></span>
                    <span className="up-plats">{p.targets.map((x) => <Icon key={x.platform} name={x.platform} size="sm" label={PLATFORM_LABEL[x.platform]} />)}</span>
                  </Link>
                ))}
              </div>
            )}
            {h.best.length > 0 && canEdit && (
              <div className="best-chips" style={{ marginTop: 12 }}><small className="muted"><Icon name="sparkle" size="sm" />{L("أفضل أوقاتك القادمة:", "Your next best times:")}</small>
                {h.best.map((b) => <Link key={b.iso} href={`/compose?d=${b.day}&t=${b.time}`} className="chip ghost">{fmt(lang, `${b.day}T12:00:00Z`, { weekday: "short" })} · {b.time}</Link>)}
              </div>
            )}
          </div>
          {h.facts.length > 0 && (
            <div className="panel">
              <div className="section-title" style={{ marginBottom: 6 }}><h2>{L("الجديد", "What's new")}</h2><Link href="/facts" className="btn quiet sm">{t("more")}<Icon name="chevron" size="sm" className="flip" /></Link></div>
              <div className="rows">
                {h.facts.map((f) => <div key={f.id} className="row"><span className="r-main"><span className="plat"><Icon name="note" size="sm" /></span><span dir="auto">{f.summary ?? f.line}</span></span></div>)}
              </div>
            </div>
          )}
          <div className="panel">
            <div className="section-title" style={{ marginBottom: 14 }}><h2>{t("line_status")}</h2></div>
            <LineStatus lines={ctx.lines} t={t} />
          </div>
        </section>
      </div>
    </Shell>
  );
}
