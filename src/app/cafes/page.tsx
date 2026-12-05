import { Shell } from "@/components/Shell";
import { CafeList } from "@/components/CafeList";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listCafes, sheetLink } from "@/lib/cafes";
import { getSetting } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function CafesPage() {
  const ctx = await pageCtx();
  const { lang, t } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const { db } = runtime();
  const cafes = listCafes(db);
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("nav_cafes")}</h1>
        <p>{L("المقاهي الشريكة من ورقة الفريق، تتحدّث تلقائيًا. الردود والخطط تعرفها.", "Partner cafés from the team's sheet, kept up to date by themselves. Replies and plans know them.")}</p></div></div>
      <CafeList cafes={cafes} lang={lang} canEdit={ctx.can("editor")} isAdmin={ctx.can("admin")} sheet={sheetLink(db)}
        syncedAt={getSetting(db, "cafes_synced_at")} syncError={getSetting(db, "cafes_sync_error")} hasBundle={!!getSetting(db, "bundle_api_key")} />
    </Shell>
  );
}
