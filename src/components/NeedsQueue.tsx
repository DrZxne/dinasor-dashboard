"use client";
// Home's "Needs you" list. Select several posts to approve or delete them together.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { TicketActions } from "./TicketActions";
import { useConfirm } from "./Confirm";
import { useSelection, SelectBox, BulkBar } from "./Bulk";

type Kind = "approve" | "manual" | "failed" | "missed" | "reconnect";
export type Ticket = {
  key: string; kind: Kind | "inbox"; icon: string; what: string; detail: string;
  post?: { id: string; version: number; tiktok: boolean; platform?: string; mediaId?: string };
};
type Labels = { review: string; share: string; done: string; publish: string; fix: string; open: string; err: string };

const VISIBLE = 4;

export function NeedsQueue({ tickets, lang, canEdit, isAdmin, labels, t }: {
  tickets: Ticket[]; lang: "ar" | "en"; canEdit: boolean; isAdmin: boolean; labels: Labels;
  t: { needsYou: string; reviewAll: string; allClear: string; allClearSub: string; inboxTitle: string; consent: string };
}) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const sel = useSelection<string>();
  const [ask, dialog] = useConfirm();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");

  const selectable = (k: Ticket) => canEdit && !!k.post && (k.kind === "approve" || k.kind === "missed");
  const pickable = tickets.filter(selectable);
  const picked = pickable.filter((k) => sel.picked.has(k.key));
  const toApprove = picked.filter((k) => k.kind === "approve");
  const count = tickets.filter((k) => k.kind !== "inbox").length;
  const drafts = tickets.filter((k) => k.kind === "approve").length;
  const shown = sel.on || all ? tickets : tickets.slice(0, VISIBLE + (tickets[0]?.kind === "inbox" ? 1 : 0));
  const hidden = tickets.length - shown.length;

  async function run(action: "approve" | "delete", list: Ticket[]) {
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/posts/bulk", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, items: list.map((k) => ({ id: k.post!.id, version: k.post!.version })) }) });
      const j = (await r.json().catch(() => ({}))) as { done?: number; failed?: { id: string; message: string }[]; message?: string };
      if (!r.ok) { setMsg(j.message ?? labels.err); return; }
      const done = j.done ?? 0, failed = j.failed ?? [];
      const what = action === "approve" ? L(`اعتُمد ${done}`, `Approved ${done}`) : L(`حُذف ${done}`, `Deleted ${done}`);
      router.refresh();
      if (failed.length) {
        setMsg(`${what} · ${L(`تعذّر ${failed.length}`, `${failed.length} couldn't`)}: ${failed[0].message}`);
        sel.only(failed.map((f) => list.find((k) => k.post!.id === f.id)?.key ?? "").filter(Boolean));
      } else { setNote(what); sel.stop(); }
    } finally { setBusy(false); }
  }

  async function approve() {
    const tiktok = toApprove.some((k) => k.post!.tiktok);
    const ok = await ask({ title: L(`اعتماد ${toApprove.length} منشور؟`, `Approve ${toApprove.length} posts?`),
      body: tiktok ? t.consent : L("ستُنشر في مواعيدها.", "They'll go out at their scheduled times."),
      ok: L("اعتمد", "Approve"), cancel: L("إلغاء", "Cancel"), art: "/brand/05-celebrate.png" });
    if (ok) await run("approve", toApprove);
  }
  async function remove() {
    const ok = await ask({ title: L(`حذف ${picked.length} منشور؟`, `Delete ${picked.length} posts?`),
      body: L("لا يمكن التراجع عن الحذف.", "This can't be undone."), ok: L("احذف", "Delete"), cancel: L("إلغاء", "Cancel"), danger: true });
    if (ok) await run("delete", picked);
  }

  return (
    <>
      {dialog}
      <div className="section-title">
        <h2 id="needs">{t.needsYou}</h2>
        {count ? <span className="badge num">{count}</span> : null}
        {note && !sel.on && <span className="ok-note" role="status">{note}</span>}
        <span className="st-end">
          {drafts > 0 && canEdit && !sel.on && <Link href="/review" className="btn quiet sm">{t.reviewAll}<Icon name="chevron" size="sm" className="flip" /></Link>}
          {pickable.length > 0 && !sel.on && <button type="button" className="btn sm" onClick={() => { setNote(""); setMsg(""); sel.start(); }}><Icon name="check" size="sm" />{L("تحديد", "Select")}</button>}
        </span>
      </div>
      {tickets.length === 0 ? (
        <div className="clear">
          <img src="/brand/05-celebrate.png" alt="" />
          <div><h2>{t.allClear}</h2><p>{t.allClearSub}</p></div>
        </div>
      ) : (
        <div className={`tickets${sel.on ? " selecting" : ""}`}>
          {shown.map((k) => {
            if (k.kind === "inbox") return (
              <article key={k.key} className="ticket approve">
                <span className="t-ic"><Icon name="send" /></span>
                <span className="t-what">{k.what}</span>
                <span className="t-detail">{t.inboxTitle}</span>
                <div className="t-act"><Link href="/inbox" className="btn primary sm">{labels.open}</Link></div>
              </article>
            );
            const can = sel.on && selectable(k);
            const on = sel.picked.has(k.key);
            return (
              <article key={k.key} className={`ticket ${k.kind}${can ? " pickable" : ""}${on ? " picked" : ""}`}
                onClick={can ? () => sel.toggle(k.key) : undefined}>
                <span className="t-ic"><Icon name={k.icon} /></span>
                <span className="t-what">{k.what}</span>
                <span className="t-detail">{k.detail}</span>
                {can && <SelectBox on={on} onToggle={() => sel.toggle(k.key)} label={k.what} />}
                {!sel.on && (
                  <TicketActions canEdit={canEdit} isAdmin={isAdmin} labels={labels}
                    item={k.kind === "reconnect" || !k.post ? { kind: "reconnect" } : { kind: k.kind, postId: k.post.id, version: k.post.version, platform: k.post.platform, mediaId: k.post.mediaId }} />
                )}
              </article>
            );
          })}
          {hidden > 0 && <button type="button" className="btn quiet sm more-tickets" onClick={() => setAll(true)}>{L(`عرض ${hidden} أخرى`, `Show ${hidden} more`)}<Icon name="chevron" size="sm" className="pick-chev" /></button>}
        </div>
      )}
      {sel.on && (
        <BulkBar lang={lang} count={picked.length} allPicked={picked.length === pickable.length} msg={msg}
          onAll={() => sel.setAll(pickable.map((k) => k.key))} onClose={() => { setMsg(""); sel.stop(); }}>
          <button type="button" className="btn primary sm" disabled={busy || toApprove.length === 0} onClick={approve}>
            <Icon name="check" size="sm" />{L("اعتمد", "Approve")}{toApprove.length ? <span className="num"> {toApprove.length}</span> : null}
          </button>
          <button type="button" className="btn sm danger" disabled={busy || picked.length === 0} onClick={remove}>
            <Icon name="trash" size="sm" />{L("احذف", "Delete")}
          </button>
        </BulkBar>
      )}
    </>
  );
}
