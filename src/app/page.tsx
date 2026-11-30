import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { LineStatus } from "@/components/LineStatus";
import { TicketActions } from "@/components/TicketActions";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { needsYou, listPostsBetween, type NeedsYou, type Post } from "@/lib/repo";
import { fmt, fmtTime, riyadhDay, riyadhToIso, type translator } from "@/lib/i18n";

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

  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div>
          <h1>{fmt(lang, now, { weekday: "long", day: "numeric", month: "long" })}</h1>
          <p>{items.length ? `${t("needs_you")}: ${items.length}` : t("all_clear")}</p>
        </div>
        {canEdit && <Link href="/compose" className="btn primary"><Icon name="plus" />{t("nav_compose")}</Link>}
      </div>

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
            <div className="section-title" style={{ marginBottom: 14 }}><h2>{t("line_status")}</h2></div>
            <LineStatus lines={ctx.lines} t={t} />
          </div>
        </section>
      </div>
    </Shell>
  );
}
