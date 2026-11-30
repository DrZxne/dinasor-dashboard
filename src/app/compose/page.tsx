import { Shell } from "@/components/Shell";
import { Composer, type TemplateMeta } from "@/components/Composer";
import { pageCtx } from "@/lib/page";
import { TEMPLATES, type TemplateId } from "@/templates";
import { riyadhDay } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ d?: string; t?: string }> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("editor");
  const { t, lang } = ctx;
  const templates: TemplateMeta[] = (Object.keys(TEMPLATES) as TemplateId[]).map((id) => ({ id, w: TEMPLATES[id].w, h: TEMPLATES[id].h, ground: TEMPLATES[id].ground, fields: TEMPLATES[id].fields }));
  // Default slot: next whole hour, Riyadh time.
  const next = new Date(Date.now() + 3600_000);
  const hh = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", hour12: false }).format(next);
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("compose_title")}</h1></div></div>
      <Composer lang={lang} templates={templates} defaultDay={/^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : riyadhDay(next)} defaultTime={/^\d{2}:\d{2}$/.test(sp.t ?? "") ? sp.t! : `${hh}:00`}
        usable={ctx.lines.filter((l) => l.state === "on" || l.state === "hand").map((l) => l.platform)} />
    </Shell>
  );
}
