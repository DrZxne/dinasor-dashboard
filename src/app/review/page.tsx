import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ReviewRail } from "@/components/ReviewRail";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { needsYou } from "@/lib/repo";
import { getMedia } from "@/lib/media";
import { fmt, fmtTime } from "@/lib/i18n";
import { findEvergreenIssues } from "@/lib/evergreen";

export const dynamic = "force-dynamic";

/** Phone-first approval: each draft fills the screen, swipe up for the next, approve from the side rail. */
export default async function Review() {
  const ctx = await pageCtx("editor");
  const { t, lang } = ctx;
  const { db } = runtime();
  const drafts = needsYou(db).flatMap((n) => (n.kind === "approve" ? [n.post] : []));
  return (
    <div className="review" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="rv-close"><Link href="/" aria-label={t("cancel")}><Icon name="close" /></Link></div>
      {drafts.length === 0 && (
        <section className="rv" style={{ alignItems: "center", justifyItems: "center", gridTemplateColumns: "1fr" }}>
          <div className="rv-info" style={{ textAlign: "center", justifyItems: "center" }}>
            <img src="/brand/05-celebrate.png" alt="" width={120} height={120} />
            <h1>{t("all_clear")}</h1>
            <Link href="/" className="btn primary">{t("nav_today")}</Link>
          </div>
        </section>
      )}
      {drafts.map((p) => {
        const m = p.mediaIds[0] ? getMedia(db, p.mediaIds[0]) : null;
        const blocked = findEvergreenIssues(p.caption).length > 0;
        return (
          <section key={p.id} className="rv">
            <div className="rv-media">
              {m?.mime.startsWith("video/") ? <video src={`/media/${m.id}`} muted loop playsInline autoPlay /> : m ? <img src={`/media/${m.id}`} alt="" /> : <img src="/brand/06-thinking.png" alt="" style={{ width: 160 }} />}
            </div>
            <div className="rv-info">
              <span className="chips">
                <span className="chip">{t(`k_${p.kind}` as "k_post")} · <span className="num">{fmt(lang, p.scheduledAt, { weekday: "short", day: "numeric", month: "short" })} {fmtTime(lang, p.scheduledAt)}</span></span>
                {p.targets.map((x) => <span key={x.platform} className="chip">{PLATFORM_LABEL[x.platform]}</span>)}
              </span>
              {p.caption && <p>{p.caption}</p>}
              {blocked && <p className="alert bad">{t("evergreen_block")}</p>}
            </div>
            <ReviewRail postId={p.id} version={p.version} blocked={blocked} hasTikTok={p.targets.some((x) => x.platform === "tiktok")}
              labels={{ approve: t("approve"), edit: t("edit"), consent: t("tiktok_consent"), err: t("err_generic"), cancel: t("cancel") }} />
          </section>
        );
      })}
    </div>
  );
}
