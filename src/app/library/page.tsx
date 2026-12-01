import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/Segmented";
import { AssetGrid } from "@/components/AssetGrid";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listAssets, assetTags } from "@/lib/publishing";

export const dynamic = "force-dynamic";
type SP = { type?: string; tag?: string; q?: string };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await pageCtx();
  const { lang, t } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const sp = await searchParams;
  const type = sp.type === "image" || sp.type === "video" ? sp.type : undefined;
  const { db } = runtime();
  const assets = listAssets(db, { type, tag: sp.tag || undefined, text: sp.q?.trim() || undefined });
  const tags = assetTags(db);
  const href = (p: Partial<SP>) => {
    const next = { type, tag: sp.tag, q: sp.q, ...p };
    const qs = Object.entries(next).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
    return `/library${qs ? `?${qs}` : ""}`;
  };
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("nav_library")}</h1><p>{L("كل الصور والفيديوهات في مكان واحد. سمّها ووسمها لتجدها بسرعة.", "Every image and video in one place. Name and tag them to find them fast.")}</p></div>
        <form className="search" action="/library">
          <Icon name="search" size="sm" />
          {type && <input type="hidden" name="type" value={type} />}
          <input name="q" defaultValue={sp.q ?? ""} placeholder={L("ابحث بالاسم أو الوسم", "Search by name or tag")} dir="auto" />
        </form>
      </div>
      <div className="lib-bar">
        <Segmented label={t("nav_library")} items={[
          { label: L("الكل", "All"), href: href({ type: undefined }), active: !type },
          { label: L("صور", "Images"), href: href({ type: "image" }), active: type === "image" },
          { label: L("فيديو", "Videos"), href: href({ type: "video" }), active: type === "video" },
        ]} />
        <div className="chips">
          {sp.tag && <Link className="chip ghost" href={href({ tag: undefined })}>× {sp.tag}</Link>}
          {tags.filter((x) => x !== sp.tag).map((x) => <Link key={x} className="chip ghost" href={href({ tag: x })}><Icon name="tag" size="sm" />{x}</Link>)}
        </div>
      </div>
      <AssetGrid lang={lang} assets={assets} canEdit={ctx.can("editor")} />
    </Shell>
  );
}
