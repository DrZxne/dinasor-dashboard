"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { DatePicker, TimePicker } from "./DatePicker";
import { translator, riyadhToIso, type Lang } from "@/lib/i18n";
import { findEvergreenIssues } from "@/lib/evergreen";
import { targetsFor, type Platform, type PostKind } from "@/lib/kinds";
import { addTags } from "@/lib/hashtags";
import { freeTimes, type Slot } from "@/lib/slots";
import { readFile } from "@/lib/read-file";

const PLABEL: Record<Platform, string> = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" };
const OK_TYPE = /^(image\/(png|jpeg|webp)|video\/(mp4|quicktime))$/;
type Row = { key: string; file: File; thumb: string; kind: PostKind; mediaId?: string; caption: string; day: string; time: string;
  state: "wait" | "up" | "ai" | "ready" | "saving" | "saved" | "error"; error?: string };

/** Several files at once: each gets its format, caption and hashtags, and the next free saved time. One press schedules them all. */
export function BatchComposer({ files, lang, usable, slots, taken, best, defaultDay, defaultTime, hasAi, autoTags, onExit }: {
  files: File[]; lang: Lang; usable: Platform[]; slots: Slot[]; taken: string[]; best: { day: string; time: string }[];
  defaultDay: string; defaultTime: string; hasAi: boolean; autoTags: string[]; onExit: () => void;
}) {
  const t = translator(lang);
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  // Times: the next free saved times; without saved times, the best times, then one a day at the default hour.
  const times = useMemo(() => {
    const free = freeTimes(slots, taken, files.length);
    const pool = free.length ? free : best.slice(0, files.length);
    const out = [...pool];
    let d = out.length ? out[out.length - 1].day : defaultDay;
    while (out.length < files.length) { d = new Date(Date.parse(`${d}T12:00:00Z`) + 864e5).toISOString().slice(0, 10); out.push({ day: d, time: out[0]?.time ?? defaultTime }); }
    return out;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [rows, setRows] = useState<Row[]>(() => files.filter((f) => OK_TYPE.test(f.type)).slice(0, 14).map((f, i) => ({
    key: `${i}-${f.name}`, file: f, thumb: URL.createObjectURL(f), kind: f.type.startsWith("video/") ? "reel" : "post", caption: "", day: times[i].day, time: times[i].time, state: "wait",
  })));
  const [nets, setNets] = useState<Platform[]>(usable.filter((p) => targetsFor("reel").includes(p) || targetsFor("post").includes(p)));
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState("");
  const started = useRef(false);
  const skipped = files.length - rows.length;
  const patch = (key: string, p: Partial<Row>) => setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...p } : r)));

  // One file at a time: upload, read a few frames, ask Claude for the caption and hashtags.
  useEffect(() => {
    if (started.current) return; started.current = true;
    (async () => {
      for (const r of rows) {
        try {
          patch(r.key, { state: "up" });
          const info = await readFile(r.file);
          const isVid = r.file.type.startsWith("video/");
          const kind: PostKind = isVid ? (info.h > info.w * 1.05 || !info.w ? "reel" : "video") : info.h / Math.max(1, info.w) > 1.6 ? "story" : "post";
          const fd = new FormData(); fd.set("file", r.file);
          const up = await fetch("/api/media", { method: "POST", body: fd }); const uj = await up.json();
          if (!up.ok) throw new Error(uj.message ?? t("err_generic"));
          let caption = kind === "story" ? "" : addTags("", autoTags);
          if (kind !== "story" && hasAi && info.frames.length) {
            patch(r.key, { kind, mediaId: uj.media.id, state: "ai" });
            const a = await fetch("/api/ai/post-kit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, idea: "", frames: info.frames }) });
            const aj = await a.json().catch(() => ({}));
            if (a.ok) caption = addTags(aj.captions?.[0] ?? "", [...autoTags, ...(aj.hashtags ?? [])]);
          }
          patch(r.key, { kind, mediaId: uj.media.id, caption, state: "ready" });
        } catch (e) { patch(r.key, { state: "error", error: (e as Error).message }); }
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = rows.filter((r) => r.state === "ready");
  const working = rows.some((r) => r.state === "wait" || r.state === "up" || r.state === "ai" || r.state === "saving");
  const issues = (r: Row) => (r.kind === "story" ? [] : findEvergreenIssues(r.caption));
  const blocked = ready.some((r) => issues(r).length > 0);
  const needConsent = nets.includes("tiktok") && ready.some((r) => targetsFor(r.kind).includes("tiktok"));

  async function saveAll(approve: boolean) {
    setMsg("");
    let ok = 0;
    for (const r of ready) {
      const platforms = nets.filter((p) => targetsFor(r.kind).includes(p));
      if (!platforms.length) { patch(r.key, { state: "error", error: L("لا توجد منصة لهذا النوع", "No chosen platform takes this format") }); continue; }
      patch(r.key, { state: "saving" });
      try {
        const res = await fetch("/api/posts", { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: r.kind, caption: r.kind === "story" ? "" : r.caption, platforms, mediaIds: [r.mediaId], scheduledAt: riyadhToIso(r.day, r.time), approve, campaignId: null }) });
        const j = await res.json();
        if (!res.ok) throw new Error(j.message ?? t("err_generic"));
        patch(r.key, { state: "saved" }); ok++;
      } catch (e) { patch(r.key, { state: "error", error: (e as Error).message }); }
    }
    if (ok) { setMsg(L(`تمت جدولة ${ok}`, `${ok} scheduled`)); router.refresh(); }
  }

  const stateLabel = (r: Row) => ({ wait: L("بالانتظار", "Waiting"), up: L("جارٍ الرفع…", "Uploading…"), ai: L("Claude يكتب النص…", "Claude is writing…"), ready: "", saving: L("جارٍ الحفظ…", "Saving…"), saved: L("تمت الجدولة ✓", "Scheduled ✓"), error: r.error ?? t("err_generic") })[r.state];

  return (
    <div className="stack batch">
      <section className="panel stack">
        <div className="batch-head">
          <div><h2>{L(`${rows.length} ملفات لهذا الأسبوع`, `${rows.length} files for the week`)}</h2>
            <small className="muted">{slots.length ? L("كل ملف أخذ أقرب وقت محفوظ فاضي. غيّر أي وقت أو نص قبل الجدولة.", "Each file took the next free saved time. Change any time or caption before scheduling.")
              : L("احفظ أوقاتك في المنشور العادي لتتوزع الملفات عليها تلقائيًا.", "Save your posting times in the normal composer and files spread over them by themselves.")}
              {skipped > 0 && ` ${L(`(تخطّينا ${skipped})`, `(skipped ${skipped})`)}`}</small></div>
          <button type="button" className="btn quiet sm" onClick={onExit} disabled={working}><Icon name="close" size="sm" />{L("منشور واحد", "Single post")}</button>
        </div>
        <div className="field"><span>{t("platforms")}</span>
          <div className="pick" role="group">{usable.map((p) => <button key={p} type="button" aria-pressed={nets.includes(p)} onClick={() => setNets((c) => (c.includes(p) ? c.filter((x) => x !== p) : [...c, p]))}><Icon name={p} size="sm" />{PLABEL[p]}</button>)}</div>
        </div>
      </section>

      <ol className="batch-list">
        {rows.map((r) => (
          <li key={r.key} className={`panel batch-row ${r.state}`}>
            <div className="batch-thumb">{r.file.type.startsWith("video/") ? <video src={r.thumb} muted playsInline preload="metadata" /> : <img src={r.thumb} alt="" />}<span className="chip">{t(`k_${r.kind}` as "k_post")}</span></div>
            <div className="batch-body">
              <div className="grid2">
                <DatePicker lang={lang} value={r.day} onChange={(v) => patch(r.key, { day: v })} min={new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)} />
                <TimePicker lang={lang} value={r.time} onChange={(v) => patch(r.key, { time: v })} />
              </div>
              {r.kind === "story" ? <p className="muted small">{t("story_no_caption")}</p>
                : <textarea className="textarea" dir="auto" rows={3} value={r.caption} disabled={r.state !== "ready"} placeholder={L("النص", "Caption")} onChange={(e) => patch(r.key, { caption: e.target.value })} />}
              {issues(r).length > 0 && <p className="alert bad small" role="status"><Icon name="alert" size="sm" />{t("evergreen_block")}</p>}
              {stateLabel(r) && <small className={`batch-state ${r.state}`} role="status">{(r.state === "up" || r.state === "ai" || r.state === "saving") && <span className="spin" />}{stateLabel(r)}</small>}
            </div>
            {r.state !== "saved" && r.state !== "saving" && <button type="button" className="icon-btn" aria-label={L("إزالة", "Remove")} onClick={() => setRows((c) => c.filter((x) => x.key !== r.key))}><Icon name="close" size="sm" /></button>}
          </li>
        ))}
      </ol>

      <section className="panel stack">
        {needConsent && <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t("tiktok_consent")}</label>}
        {msg && <p className="alert ok" role="status"><Icon name="check" size="sm" />{msg} · <a href="/calendar">{L("افتح التقويم", "Open the calendar")}</a></p>}
        <div className="actions-bar">
          <button type="button" className="btn primary" disabled={working || !ready.length || blocked || (needConsent && !consent)} onClick={() => saveAll(true)}><Icon name="check" size="sm" />{L(`جدولة الكل (${ready.length})`, `Schedule all (${ready.length})`)}</button>
          <button type="button" className="btn quiet" disabled={working || !ready.length} onClick={() => saveAll(false)}>{L("حفظ الكل كمسودات", "Save all as drafts")}</button>
        </div>
      </section>
    </div>
  );
}
