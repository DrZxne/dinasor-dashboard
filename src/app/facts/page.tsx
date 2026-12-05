import { Shell } from "@/components/Shell";
import { FactsLog } from "@/components/FactsLog";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { allFacts } from "@/lib/facts";
import { getAbout } from "@/lib/about";
import { AboutCard } from "@/components/AboutCard";

export const dynamic = "force-dynamic";

export default async function FactsPage() {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const today = new Date().toISOString().slice(0, 10);
  const facts = allFacts(runtime().db).map((f) => ({ ...f, expired: !!f.endDate && f.endDate < today }));
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("facts_title")}</h1><p>{t("facts_sub")}</p></div></div>
      <div className="stack">
        <AboutCard lang={lang} canEdit={ctx.can("editor")} {...getAbout(runtime().db)} />
        <FactsLog lang={lang} canEdit={ctx.can("editor")} facts={facts} />
      </div>
    </Shell>
  );
}
