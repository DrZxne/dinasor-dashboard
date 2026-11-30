import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { PostEditor } from "@/components/PostEditor";
import { pageCtx, PLATFORM_LABEL } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { getPost } from "@/lib/repo";
import { getMedia } from "@/lib/media";
import { getUser } from "@/lib/users";
import { listActivity } from "@/lib/activity";
import { fmt, fmtTime, riyadhDay } from "@/lib/i18n";
import { sayAction } from "@/lib/activity-labels";

export const dynamic = "force-dynamic";

export default async function PostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const { id } = await params;
  const { saved } = await searchParams;
  const { db } = runtime();
  const post = getPost(db, id);
  if (!post) notFound();
  const media = post.mediaIds.map((m) => getMedia(db, m)).filter(Boolean) as { id: string; mime: string }[];
  const who = (uid: string | null) => (uid ? getUser(db, uid)?.name ?? "—" : null);
  const history = listActivity(db, { subjectId: id, limit: 30 });
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(post.scheduledAt));
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div>
          <h1>{t(`k_${post.kind}` as "k_post")} · <span className="num">{fmt(lang, post.scheduledAt, { weekday: "long", day: "numeric", month: "long" })} {fmtTime(lang, post.scheduledAt)}</span></h1>
          <p>{t(`s_${post.status}` as "s_draft")}{post.createdBy ? ` · ${t("created_by")} ${who(post.createdBy)}` : ""}{post.approvedBy ? ` · ${t("approved_by")} ${who(post.approvedBy)}` : ""}</p>
        </div>
      </div>
      <div className="compose">
        <div className="stack">
          {saved && <p className="alert ok">{saved === "approved" ? t("approved_ok") : t("saved")}</p>}
          <section className="panel">
            <h2>{t("platforms")}</h2>
            <div className="rows">
              {post.targets.map((x) => (
                <div key={x.platform} className="row">
                  <div className="r-main"><span className="plat"><Icon name={x.platform} /></span>
                    <div><b>{PLATFORM_LABEL[x.platform]}</b>{x.error && <p className="muted" style={{ fontSize: ".85rem" }}>{x.error}</p>}</div></div>
                  <span className={`chip ${x.status}`}><span className="dot" />{t(`ts_${x.status}` as "ts_pending")}</span>
                </div>
              ))}
            </div>
          </section>
          <PostEditor lang={lang} canEdit={ctx.can("editor")}
            post={{ id: post.id, kind: post.kind, status: post.status, caption: post.caption, version: post.version, day: riyadhDay(post.scheduledAt), time,
              hasTikTok: post.targets.some((x) => x.platform === "tiktok"), hasX: post.targets.some((x) => x.platform === "x"),
              manual: post.targets.filter((x) => x.status === "manual").map((x) => x.platform), mediaId: post.mediaIds[0] ?? null }} />
          <section className="panel">
            <h2>{t("history")}</h2>
            <div className="feed">
              {history.map((a) => (
                <div key={a.id} className="ev"><span className="avatar">{a.userName ? [...a.userName][0] : "·"}</span>
                  <span><b>{a.userName ?? "—"}</b> <span className="muted">{sayAction(a.action, lang)}</span></span>
                  <time className="num">{fmt(lang, a.at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })}</time></div>
              ))}
            </div>
          </section>
        </div>
        <aside className="preview">
          <div className={`phone ${post.kind === "post" ? "feed" : ""}`}>
            <div className="screen">
              {media[0] ? (media[0].mime.startsWith("video/") ? <video src={`/media/${media[0].id}`} controls playsInline muted /> : <img src={`/media/${media[0].id}`} alt="" />) : <div className="ph"><img src="/brand/06-thinking.png" alt="" /></div>}
            </div>
          </div>
        </aside>
      </div>
    </Shell>
  );
}
