"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { FileDrop } from "./FileDrop";
import { useConfirm } from "./Confirm";
import { DatePicker, TimePicker } from "./DatePicker";
import { postAction, shareMedia } from "./TicketActions";
import { translator, riyadhToIso, type Lang } from "@/lib/i18n";
import { findEvergreenIssues } from "@/lib/evergreen";

type P = { id: string; kind: string; status: string; caption: string; version: number; day: string; time: string; hasTikTok: boolean; hasX: boolean; manual: string[]; mediaId: string | null };
const EDITABLE = ["draft", "approved", "scheduled", "missed", "failed"];

export function PostEditor({ post, lang, canEdit }: { post: P; lang: Lang; canEdit: boolean }) {
  const t = translator(lang);
  const router = useRouter();
  const [caption, setCaption] = useState(post.caption);
  const [day, setDay] = useState(post.day);
  const [time, setTime] = useState(post.time);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "bad" | "ok"; text: string } | null>(null);
  const [ask, dialog] = useConfirm();
  const issues = useMemo(() => findEvergreenIssues(caption), [caption]);
  const editable = canEdit && EDITABLE.includes(post.status);
  const dirty = caption !== post.caption || day !== post.day || time !== post.time;
  const xOver = post.hasX && [...caption].length > 280;

  async function call(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ kind: "ok", text: ok }); router.refresh(); }
    catch (e) { setMsg({ kind: "bad", text: (e as Error).message || t("err_generic") }); }
    finally { setBusy(false); }
  }
  const patch = () => call(async () => {
    const r = await fetch(`/api/posts/${post.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ caption, scheduledAt: riyadhToIso(day, time), version: post.version }) });
    const j = await r.json();
    if (r.status === 409) throw new Error(t("stale", { name: j.byName ?? "—" }));
    if (!r.ok) throw new Error(j.message);
  }, t("saved"));
  const remove = async () => {
    if (!(await ask({ title: t("confirm_delete"), ok: t("delete"), cancel: t("cancel"), danger: true }))) return;
    call(async () => { const r = await fetch(`/api/posts/${post.id}`, { method: "DELETE" }); if (!r.ok) throw new Error((await r.json()).message); router.push("/"); }, t("saved"));
  };

  async function attach(file: File) {
    await call(async () => {
      const fd = new FormData(); fd.set("file", file);
      const up = await fetch("/api/media", { method: "POST", body: fd });
      const uj = await up.json();
      if (!up.ok) throw new Error(uj.message);
      const r = await fetch(`/api/posts/${post.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ mediaIds: [uj.media.id], version: post.version }) });
      const j = await r.json();
      if (r.status === 409) throw new Error(t("stale", { name: j.byName ?? "—" }));
      if (!r.ok) throw new Error(j.message);
    }, t("saved"));
  }

  if (!canEdit) return <p className="alert wait">{t("viewer_note")}</p>;
  return (
    <section className="panel stack">
      {dialog}
      {editable && post.kind !== "story" && (
        <label className="field"><span>{t("caption")}</span>
          <textarea className="textarea" value={caption} onChange={(e) => setCaption(e.target.value)} dir="auto" />
          {post.hasX && <span className={`counter num${xOver ? " over" : ""}`}>{[...caption].length} / 280</span>}
        </label>
      )}
      {editable && issues.length > 0 && <div className="alert bad"><Icon name="alert" size="sm" /><div>{t("evergreen_block")}<div className="issues">{[...new Set(issues.map((i) => i.match))].map((m) => <mark key={m}>{m}</mark>)}</div></div></div>}
      {editable && (
        <div className="grid2">
          <div className="field"><span>{t("date")}</span><DatePicker lang={lang} value={day} onChange={setDay} /></div>
          <div className="field"><span>{t("time")}</span><TimePicker lang={lang} value={time} onChange={setTime} /></div>
        </div>
      )}
      {editable && (
        <div className="field"><span>{t("choose_file")}</span>
          <FileDrop accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime" onFile={attach} title={t("drop_title")} hint={t("drop_any")} disabled={busy} />
        </div>
      )}
      {post.status === "draft" && post.hasTikTok && <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t("tiktok_consent")}</label>}
      {msg && <p className={`alert ${msg.kind}`} role="alert">{msg.text}</p>}
      <div className="actions-bar">
        {post.status === "draft" && <button className="btn primary" disabled={busy || dirty || issues.length > 0 || xOver || (post.hasTikTok && !consent)} onClick={() => call(() => postAction(post.id, { action: "approve", version: post.version }), t("approved_ok"))}><Icon name="check" size="sm" />{t("approve")}</button>}
        {editable && dirty && <button className="btn dark" disabled={busy} onClick={patch}>{t("save")}</button>}
        {["missed", "failed", "partial"].includes(post.status) && <button className="btn primary" disabled={busy} onClick={() => call(() => postAction(post.id, { action: "publish_now" }), t("saved"))}><Icon name="send" size="sm" className="flip" />{t("a_publish_now")}</button>}
        {post.manual.map((p) => (
          <span key={p} className="actions-bar">
            {post.mediaId && <button className="btn" onClick={() => shareMedia(post.mediaId!).catch(() => {})}><Icon name="share" size="sm" />{t("a_share")}</button>}
            <button className="btn primary" disabled={busy} onClick={() => call(() => postAction(post.id, { action: "manual_done", platform: p }), t("saved"))}><Icon name="check" size="sm" />{t("a_done")}</button>
          </span>
        ))}
        {["draft", "missed", "approved", "scheduled"].includes(post.status) && <button className="btn quiet danger" disabled={busy} onClick={remove}><Icon name="trash" size="sm" />{t("delete")}</button>}
      </div>
    </section>
  );
}
