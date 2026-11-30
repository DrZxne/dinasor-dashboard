import { Shell } from "@/components/Shell";
import { InboxList } from "@/components/InboxList";
import { Segmented } from "@/components/Segmented";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listInbox, autoSendAllowed, type InboxFilter } from "@/lib/inbox";
import { getCred } from "@/lib/connect";

export const dynamic = "force-dynamic";

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const f = ((await searchParams).f ?? "needs") as InboxFilter;
  const filter: InboxFilter = ["needs", "auto", "all"].includes(f) ? f : "needs";
  const { db, cfg } = runtime();
  const items = listInbox(db, filter);
  const hasAi = !!getCred(db, cfg, "anthropic_api_key");
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("inbox_title")}</h1><p>{hasAi ? (autoSendAllowed(db) ? "" : t("learning_note")) : t("no_ai_note")}</p></div>
        <Segmented label={t("inbox_title")} items={(["needs", "auto", "all"] as const).map((k) => ({ label: t(`f_${k}`), href: `/inbox?f=${k}`, active: filter === k }))} />
      </div>
      <InboxList lang={lang} canEdit={ctx.can("editor")} items={items.map((i) => ({ ...i }))} />
    </Shell>
  );
}
