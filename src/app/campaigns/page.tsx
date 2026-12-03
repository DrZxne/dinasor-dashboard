import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { CampaignForm, CampaignPosts, ArchiveCampaign } from "@/components/Campaigns";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listCampaigns, getCampaign, campaignStats } from "@/lib/publishing";
import { fmt } from "@/lib/i18n";

export const dynamic = "force-dynamic";
const nf = new Intl.NumberFormat("en");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const n = (v: number) => (v >= 100_000 ? compact.format(v) : nf.format(v));

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ id?: string; archived?: string }> }) {
  const ctx = await pageCtx();
  const { lang, t } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const sp = await searchParams;
  const { db } = runtime();
  const range = (a: string | null, b: string | null) => (a || b ? `${a ? fmt(lang, `${a}T12:00:00Z`, { day: "numeric", month: "short" }) : "…"} – ${b ? fmt(lang, `${b}T12:00:00Z`, { day: "numeric", month: "short", year: "numeric" }) : "…"}` : L("بدون تاريخ", "No dates"));

  if (sp.id) {
    const c = getCampaign(db, Number(sp.id));
    if (c) {
      const s = campaignStats(db, c.id);
      // Plain objects: the list goes to a client component.
      const recent = (db.prepare("SELECT remote_id id, platform, caption, thumbnail, published_at publishedAt, campaign_id campaignId FROM library ORDER BY published_at DESC LIMIT 40").all() as
        { id: string; platform: string; caption: string; thumbnail: string | null; publishedAt: string | null; campaignId: number | null }[]).map((r) => ({ ...r }));
      return (
        <Shell ctx={ctx}>
          <div className="page-head">
            <div>
              <Link href="/campaigns" className="back-link"><Icon name="chevron" size="sm" className="back" />{t("nav_campaigns")}</Link>
              <h1><span className="cdot" style={{ background: c.color }} />{c.name}</h1>
              <p>{range(c.startDay, c.endDay)}{c.goal ? ` · ${c.goal}` : ""}</p>
            </div>
            {ctx.can("editor") && <ArchiveCampaign id={c.id} archived={!!c.archived} lang={lang} />}
          </div>
          <div className="metrics">
            {[[L("المنشورات", "Posts"), s.posts.length], [L("المشاهدات", "Views"), s.views], [L("التفاعلات", "Engagements"), s.engagements], [L("نسبة التفاعل", "Engagement rate"), `${(s.rate * 100).toFixed(1)}%`], [L("مجدولة", "Scheduled"), s.scheduled]].map(([k, v]) => (
              <div key={String(k)} className="metric"><span>{k}</span><b className="num">{typeof v === "number" ? n(v) : v}</b><em /></div>
            ))}
          </div>
          <section>
            <div className="section-title"><h2>{L("منشورات الحملة", "Campaign posts")}</h2></div>
            {s.posts.length === 0 ? <p className="empty-line">{L("أضف منشورات من القائمة أدناه، أو اختر الحملة عند إنشاء منشور جديد.", "Add posts from the list below, or pick this campaign when you create a post.")}</p> : (
              <div className="thumbs">
                {s.posts.map((p) => (
                  <a key={p.id} className="thumb" href={p.permalink ?? "#"} target="_blank" rel="noreferrer">
                    <span className="tframe">
                      {p.thumbnail ? <img src={p.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="tph"><img src="/brand/mascot.png" alt="" /></span>}
                      <span className="tplat"><Icon name={p.platform} size="sm" /></span>
                      <span className="tstat num"><span>▶ {n(p.views)}</span><span>♥ {n(p.likes)}</span></span>
                    </span>
                    <span className="tcap" dir="auto">{p.caption}</span>
                  </a>
                ))}
              </div>
            )}
          </section>
          {ctx.can("editor") && <CampaignPosts lang={lang} campaignId={c.id} posts={recent} />}
        </Shell>
      );
    }
  }

  const list = listCampaigns(db, sp.archived === "1");
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("nav_campaigns")}</h1><p>{L("اجمع المنشورات تحت حملة واحدة وقِس نتيجتها معًا.", "Group posts under one campaign and measure them together.")}</p></div>
        <Link className="btn quiet" href={sp.archived === "1" ? "/campaigns" : "/campaigns?archived=1"}>{sp.archived === "1" ? L("الحملات النشطة", "Active campaigns") : L("عرض المؤرشفة", "Show archived")}</Link>
      </div>
      {ctx.can("editor") && <CampaignForm lang={lang} />}
      {list.length === 0 ? <div className="clear"><img src="/brand/04-sleepy.png" alt="" /><div><h2>{L("لا حملات بعد", "No campaigns yet")}</h2><p>{L("مثال: الجمعة البيضاء، افتتاح مقهى جديد.", "For example: Black Friday, a new café opening.")}</p></div></div> : (
        <div className="camp-grid">
          {list.map((c) => {
            const s = campaignStats(db, c.id);
            return (
              <Link key={c.id} href={`/campaigns?id=${c.id}`} className={`camp${c.archived ? " archived" : ""}`} style={{ ["--c" as string]: c.color }}>
                <span className="camp-head"><span className="cdot" /><b dir="auto">{c.name}</b>{c.archived ? <span className="chip">{L("مؤرشفة", "Archived")}</span> : null}</span>
                <small className="muted">{range(c.startDay, c.endDay)}</small>
                {c.goal && <p className="small" dir="auto">{c.goal}</p>}
                <span className="camp-stats num">
                  <span><b>{s.posts.length}</b>{L("منشور", "posts")}</span>
                  <span><b>{n(s.views)}</b>{L("مشاهدة", "views")}</span>
                  <span><b>{(s.rate * 100).toFixed(1)}%</b>{L("تفاعل", "engaged")}</span>
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </Shell>
  );
}
