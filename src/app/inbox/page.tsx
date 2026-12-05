import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { SmartInbox } from "@/components/SmartInbox";
import { FilterMenu } from "@/components/FilterMenu";
import { igLikesOk } from "@/lib/connect";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { autoSendAllowed } from "@/lib/inbox";
import { inboxStream, inboxCounts, allTags, listSaved, activeReplies, type Filters } from "@/lib/engage";
import { listUsers } from "@/lib/users";
import { getCred } from "@/lib/connect";
import { getWaAccount, chatModes, waSettings } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
type SP = { id?: string; net?: string; type?: string; st?: string; who?: string; tag?: string; q?: string };

export default async function InboxPage({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await pageCtx();
  const { t, lang, user } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const sp = await searchParams;
  const f: Filters = {
    net: sp.net === "instagram" || sp.net === "tiktok" || sp.net === "whatsapp" ? sp.net : undefined,
    type: sp.type === "comment" || sp.type === "dm" ? sp.type : undefined,
    st: sp.st === "done" || sp.st === "all" ? sp.st : "open",
    who: sp.who === "me" || sp.who === "none" ? sp.who : "all",
    tag: sp.tag || undefined, text: sp.q?.trim() || undefined, id: sp.id || undefined,
  };
  const { db, cfg } = runtime();
  const items = inboxStream(db, f, user.id);
  const counts = inboxCounts(db, user.id);
  const tags = allTags(db);
  const wa = getWaAccount(db);
  const users = listUsers(db).filter((u) => u.status === "active").map((u) => ({ id: u.id, name: u.name }));
  const hasAi = !!getCred(db, cfg, "anthropic_api_key");
  const href = (patch: Partial<SP>) => {
    const next: Record<string, string | undefined> = { net: f.net, type: f.type, st: f.st === "open" ? undefined : f.st, who: f.who === "all" ? undefined : f.who, tag: f.tag, q: f.text, ...patch };
    const qs = Object.entries(next).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
    return `/inbox${qs ? `?${qs}` : ""}`;
  };
  const opt = (label: React.ReactNode, h: string, on: boolean, n?: number) => (
    <Link href={h} scroll={false} aria-current={on ? "true" : undefined} className="fopt">{label}{n ? <span className="num">{n}</span> : null}</Link>
  );
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("inbox_title")}</h1><p>{hasAi ? (autoSendAllowed(db) ? L("الردود الآلية تعمل للفئات الآمنة", "Auto-replies are on for safe categories") : t("learning_note")) : t("no_ai_note")}</p></div>
        <form className="search" action="/inbox">
          <Icon name="search" size="sm" />
          {Object.entries({ net: f.net, type: f.type, st: f.st === "open" ? undefined : f.st, who: f.who === "all" ? undefined : f.who, tag: f.tag }).filter(([, v]) => v).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <input name="q" defaultValue={f.text ?? ""} placeholder={L("ابحث في الرسائل", "Search messages")} dir="auto" />
        </form>
      </div>
      <nav className="net-bar" aria-label={L("المنصة", "Network")}>
        {opt(L("الكل", "All"), href({ net: undefined }), !f.net, counts.open)}
        {opt(<><Icon name="instagram" size="sm" /><span className="nl">Instagram</span></>, href({ net: "instagram" }), f.net === "instagram", counts.instagram)}
        {opt(<><Icon name="tiktok" size="sm" /><span className="nl">TikTok</span></>, href({ net: "tiktok" }), f.net === "tiktok", counts.tiktok)}
        {(wa || counts.whatsapp > 0) && opt(<><Icon name="whatsapp" size="sm" /><span className="nl">WhatsApp</span></>, href({ net: "whatsapp" }), f.net === "whatsapp", counts.whatsapp)}
      </nav>
      <div className="inbox-layout">
        <aside className="filters" aria-label={L("الفلاتر", "Filters")}>
          <FilterMenu label={L("الفلتر", "Filter")} summary={[
            { open: L("مفتوحة", "Open"), done: L("مكتملة", "Completed"), all: L("الكل", "All") }[f.st ?? "open"],
            f.who === "me" ? L("لي", "Mine") : f.who === "none" ? L("بدون مسؤول", "Unassigned") : null,
            f.type === "comment" ? L("تعليقات", "Comments") : f.type === "dm" ? L("رسائل خاصة", "DMs") : null,
            f.tag ?? null,
          ].filter(Boolean).join(" · ")}>
          <div className="fgroup">
            <span className="flabel">{L("الحالة", "Status")}</span>
            {opt(L("مفتوحة", "Open"), href({ st: undefined }), f.st === "open", counts.open)}
            {opt(L("مكتملة", "Completed"), href({ st: "done" }), f.st === "done")}
            {opt(L("الكل", "All"), href({ st: "all" }), f.st === "all")}
          </div>
          <div className="fgroup">
            <span className="flabel">{L("المسؤول", "Assigned")}</span>
            {opt(L("الكل", "Anyone"), href({ who: undefined }), f.who === "all")}
            {opt(<><Icon name="user" size="sm" />{L("لي", "Me")}</>, href({ who: "me" }), f.who === "me", counts.me)}
            {opt(L("بدون مسؤول", "Unassigned"), href({ who: "none" }), f.who === "none", counts.none)}
          </div>
          <div className="fgroup fg-net">
            <span className="flabel">{L("المنصة", "Network")}</span>
            {opt(L("الكل", "All"), href({ net: undefined }), !f.net)}
            {opt(<><Icon name="instagram" size="sm" />Instagram</>, href({ net: "instagram" }), f.net === "instagram", counts.instagram)}
            {opt(<><Icon name="tiktok" size="sm" />TikTok</>, href({ net: "tiktok" }), f.net === "tiktok", counts.tiktok)}
            {(wa || counts.whatsapp > 0) && opt(<><Icon name="whatsapp" size="sm" />WhatsApp</>, href({ net: "whatsapp" }), f.net === "whatsapp", counts.whatsapp)}
          </div>
          <div className="fgroup">
            <span className="flabel">{L("النوع", "Type")}</span>
            {opt(L("الكل", "All"), href({ type: undefined }), !f.type)}
            {opt(L("تعليقات", "Comments"), href({ type: "comment" }), f.type === "comment", counts.comment)}
            {opt(L("رسائل خاصة", "Direct messages"), href({ type: "dm" }), f.type === "dm", counts.dm)}
          </div>
          {tags.length > 0 && (
            <div className="fgroup">
              <span className="flabel">{L("الوسوم", "Tags")}</span>
              {f.tag && opt(L("كل الوسوم", "All tags"), href({ tag: undefined }), false)}
              {tags.map((tg) => opt(<><Icon name="tag" size="sm" />{tg}</>, href({ tag: tg }), f.tag === tg))}
            </div>
          )}
          </FilterMenu>
        </aside>
        <SmartInbox lang={lang} canEdit={ctx.can("editor")} me={user.id} users={users} saved={listSaved(db)} replying={activeReplies(db)}
          items={items.map((i) => ({ ...i }))} waBot={waSettings(db).bot} igLikes={igLikesOk(db)} initial={f.id}
          modes={chatModes(db, items.filter((i) => i.platform === "whatsapp" && i.conversationId).map((i) => i.conversationId!))} />
      </div>
    </Shell>
  );
}
