import { Shell } from "@/components/Shell";
import { Composer, type TemplateMeta, type BestSlot } from "@/components/Composer";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { TEMPLATES, type TemplateId } from "@/templates";
import { riyadhDay, fmt } from "@/lib/i18n";
import { bestTimes } from "@/lib/reports";
import { listCampaigns } from "@/lib/publishing";
import { getCred } from "@/lib/connect";
import { getSets, topTags } from "@/lib/hashtags";
import { getSlots } from "@/lib/slots";

export const dynamic = "force-dynamic";

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ d?: string; t?: string; media?: string; mime?: string }> }) {
  const sp = await searchParams;
  const ctx = await pageCtx("editor");
  const { t, lang } = ctx;
  const { db, cfg } = runtime();
  const templates: TemplateMeta[] = (Object.keys(TEMPLATES) as TemplateId[]).map((id) => ({ id, w: TEMPLATES[id].w, h: TEMPLATES[id].h, ground: TEMPLATES[id].ground, fields: TEMPLATES[id].fields }));
  // Default slot: next whole hour, Riyadh time.
  const now = new Date();
  const next = new Date(now.getTime() + 3600_000);
  const hh = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", hour12: false }).format(next);
  // Best times from this account's history → the next date each one comes round.
  const todayRiyadh = riyadhDay(now);
  const todayDow = new Date(`${todayRiyadh}T12:00:00Z`).getUTCDay();
  const riyadhHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", hour12: false }).format(now));
  const best: BestSlot[] = bestTimes(db).best.map((b) => {
    let add = (b.dow - todayDow + 7) % 7;
    if (add === 0 && b.hour <= riyadhHour) add = 7;
    const d = new Date(`${todayRiyadh}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + add);
    const day = d.toISOString().slice(0, 10), time = `${String(b.hour).padStart(2, "0")}:00`;
    return { day, time, label: `${fmt(lang, `${day}T12:00:00Z`, { weekday: "short", day: "numeric", month: "short" })} · ${time}` };
  });
  const sets = getSets(db);
  // Times already booked by planned posts, so saved times hand out free ones.
  const taken = (db.prepare("SELECT scheduled_at s FROM posts WHERE status IN ('draft','approved','scheduled') AND scheduled_at > ?").all(now.toISOString()) as { s: string }[]).map((r) => r.s);
  const inSets = new Set(sets.flatMap((s) => s.tags.map((x) => x.toLowerCase())));
  // A file picked from the library ("use in post"). Copied into a plain object: database rows can't be passed to the (client) composer as they are.
  const row = sp.media && /^[\w-]+$/.test(sp.media) ? (db.prepare("SELECT id, mime FROM media WHERE id=?").get(sp.media) as { id: string; mime: string } | undefined) : undefined;
  const media = row ? { id: row.id, mime: row.mime } : null;
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("compose_title")}</h1></div></div>
      <Composer lang={lang} templates={templates} defaultDay={/^\d{4}-\d{2}-\d{2}$/.test(sp.d ?? "") ? sp.d! : riyadhDay(next)} defaultTime={/^\d{2}:\d{2}$/.test(sp.t ?? "") ? sp.t! : `${hh}:00`}
        usable={ctx.lines.filter((l) => l.state === "on" || l.state === "hand").map((l) => l.platform)}
        campaigns={listCampaigns(db).map((c) => ({ id: c.id, name: c.name, color: c.color }))} best={best} initialMedia={media} hasAi={!!getCred(db, cfg, "anthropic_api_key")} hashtagSets={sets} slots={getSlots(db)} taken={taken} manual={ctx.lines.filter((l) => l.state === "hand").map((l) => l.platform)} topTags={topTags(db, 20).filter((x) => !inSets.has(x.tag.toLowerCase())).slice(0, 8)} />
    </Shell>
  );
}
