"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { FileDrop } from "./FileDrop";
import { nextDate, slotLabel, weekdayOf, type Slot } from "@/lib/slots";
import { Pick } from "./Pick";
import { DatePicker, TimePicker } from "./DatePicker";
import { translator, riyadhToIso, type Lang } from "@/lib/i18n";
import { findEvergreenIssues } from "@/lib/evergreen";
import { targetsFor, type Platform, type PostKind } from "@/lib/kinds";
import { addTags, hasTag, tagsIn, toggleSet, parseTags, type HashtagSet, type TopTag } from "@/lib/hashtags";

export type TemplateMeta = { id: string; w: number; h: number; ground: "bean" | "sun" | "photo"; fields: string[] };
type Media = { id: string; mime: string };

const PLATFORMS: Platform[] = ["instagram", "x", "tiktok", "snapchat"];
const PLABEL: Record<Platform, string> = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" };
const KINDS: PostKind[] = ["story", "post", "reel", "video"];
const TPL_FOR: Record<PostKind, string[]> = {
  story: ["story-fact", "story-quiz", "story-thisorthat", "story-truefalse", "story-question", "story-glossary"],
  post: ["feed-post", "x-card"], reel: ["video-cover"], video: ["video-cover"],
};
const TPL_NAME: Record<string, [string, string]> = {
  "story-fact": ["معلومة قهوة", "Coffee fact"], "story-quiz": ["اختبار", "Quiz"], "story-thisorthat": ["هذا أو ذاك", "This or that"],
  "story-truefalse": ["صح أو خطأ", "True or false"], "story-question": ["صندوق أسئلة", "Question box"], "story-glossary": ["قاموس القهوة", "Coffee glossary"],
  "feed-post": ["منشور", "Feed post"], "x-card": ["بطاقة إكس", "X card"], "video-cover": ["غلاف فيديو", "Video cover"],
};
const FIELD: Record<string, [string, string]> = {
  label: ["الوسم", "Label"], headline: ["العنوان", "Headline"], body: ["النص", "Body"], cta: ["دعوة لاتخاذ إجراء", "Call to action"],
  question: ["السؤال", "Question"], a: ["الخيار أ", "Option A"], b: ["الخيار ب", "Option B"], c: ["الخيار ج", "Option C"],
  left: ["اليمين", "First option"], leftEmoji: ["رمز الخيار الأول", "First emoji"], right: ["اليسار", "Second option"], rightEmoji: ["رمز الخيار الثاني", "Second emoji"],
  statement: ["العبارة", "Statement"], term: ["المصطلح", "Term"], termEn: ["بالإنجليزية", "In English"],
};
const DEFAULTS: Record<string, Record<string, string>> = {
  "story-fact": { label: "معلومة قهوة", cta: "كوبك اليومي في تطبيق ديناصور ☕" },
  "story-quiz": { label: "اختبر نفسك", cta: "جاوب في الستوري 🦖" },
  "story-thisorthat": { label: "هذا أو ذاك", leftEmoji: "☕", rightEmoji: "🧊", cta: "صوّت في الستوري" },
  "story-truefalse": { label: "صح أو خطأ", cta: "جاوب في الستوري" },
  "story-question": { label: "اسألنا عن القهوة" },
  "story-glossary": { label: "قاموس القهوة", cta: "تابعنا لكلمة جديدة كل أسبوع" },
  "feed-post": { label: "ديناصور", cta: "حمّل تطبيق ديناصور" }, "x-card": { label: "ديناصور" }, "video-cover": { label: "ديناصور" },
};

export type BestSlot = { day: string; time: string; label: string };
export type CampaignOpt = { id: number; name: string; color: string };

/** Reads size and a few frames (base64 JPEG) from a picked file, in the browser. Never throws. */
async function readFile(file: File): Promise<{ w: number; h: number; frames: string[] }> {
  const url = URL.createObjectURL(file);
  const shot = (el: CanvasImageSource, w: number, h: number) => {
    const k = Math.min(1, 640 / Math.max(w, h)); const c = document.createElement("canvas");
    c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext("2d")!.drawImage(el, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72).split(",")[1];
  };
  const until = <T,>(p: Promise<T>, ms = 8000) => Promise.race([p, new Promise<never>((_, bad) => setTimeout(() => bad(new Error("timeout")), ms))]);
  try {
    if (file.type.startsWith("image/")) {
      const img = new Image(); img.src = url; await until(img.decode());
      return { w: img.naturalWidth, h: img.naturalHeight, frames: [shot(img, img.naturalWidth, img.naturalHeight)] };
    }
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    await until(new Promise((ok, bad) => { v.onloadeddata = ok; v.onerror = bad; }));
    const w = v.videoWidth, h = v.videoHeight, frames: string[] = [];
    for (const f of [0.12, 0.45, 0.8]) {
      v.currentTime = Math.max(0, (Number.isFinite(v.duration) ? v.duration : 1) * f);
      await until(new Promise((ok) => { v.onseeked = ok; }), 5000);
      frames.push(shot(v, w, h));
    }
    return { w, h, frames };
  } catch { return { w: 0, h: 0, frames: [] }; } finally { URL.revokeObjectURL(url); }
}

type Step = { key: string; label: string; state: "done" | "busy" | "skip" };
const STEP_ORDER = ["up", "kind", "net", "time", "cap"];

export function Composer({ lang, templates, defaultDay, defaultTime, usable, campaigns = [], best = [], initialMedia = null, hasAi = false, hashtagSets = [], topTags = [], manual = [], slots: initialSlots = [] }: { slots?: Slot[]; lang: Lang; templates: TemplateMeta[]; defaultDay: string; defaultTime: string; usable: Platform[]; campaigns?: CampaignOpt[]; best?: BestSlot[]; initialMedia?: Media | null; hasAi?: boolean; hashtagSets?: HashtagSet[]; topTags?: TopTag[]; manual?: Platform[] }) {
  const t = translator(lang);
  const L = (pair: [string, string]) => (lang === "ar" ? pair[0] : pair[1]);
  const router = useRouter();
  // Reels are what we post most, so a new post starts as a reel (an image picked from the library starts as a story, as before).
  const startKind: PostKind = initialMedia && !initialMedia.mime.startsWith("video/") ? "story" : "reel";
  const [kind, setKind] = useState<PostKind>(startKind);
  const defaults = (k: PostKind) => targetsFor(k).filter((p) => usable.includes(p));
  const [platforms, setPlatforms] = useState<Platform[]>(defaults(startKind));
  const [mode, setMode] = useState<"template" | "upload">(initialMedia || startKind === "reel" ? "upload" : "template");
  const [tplId, setTplId] = useState(TPL_FOR[startKind][0]);
  const [fields, setFields] = useState<Record<string, string>>(DEFAULTS[TPL_FOR[startKind][0]] ?? {});
  const [photo, setPhoto] = useState<Media | null>(null);
  const [media, setMedia] = useState<Media | null>(initialMedia);
  const [campaignId, setCampaignId] = useState<number | "">("");
  const [idea, setIdea] = useState("");
  const [ideas, setIdeas] = useState<string[]>([]);
  const [ideaBusy, setIdeaBusy] = useState(false);
  const [utmOpen, setUtmOpen] = useState(false);
  const [utmUrl, setUtmUrl] = useState("");
  const [utmCamp, setUtmCamp] = useState("");
  const [caption, setCaption] = useState("");
  const [day, setDay] = useState(defaultDay);
  const [time, setTime] = useState(defaultTime);
  const [slots, setSlots] = useState<Slot[]>(initialSlots);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"" | "render" | "upload" | "save">("");
  const [msg, setMsg] = useState<{ kind: "bad" | "ok"; text: string } | null>(null);
  const [sets, setSets] = useState<HashtagSet[]>(hashtagSets);
  const [editSets, setEditSets] = useState(false);
  const [draftSets, setDraftSets] = useState<{ name: string; tags: string; auto: boolean }[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [dragging, setDragging] = useState(false);
  const autoTags = sets.filter((s) => s.auto).flatMap((s) => s.tags);

  const tpl = templates.find((x) => x.id === tplId)!;
  const allowed = targetsFor(kind);
  const isVideoKind = kind === "reel" || kind === "video";
  const onImageText = mode === "template" ? Object.values(fields).join(" ") : "";
  const issues = useMemo(() => findEvergreenIssues(`${kind === "story" ? "" : caption} ${onImageText}`), [caption, onImageText, kind]);
  const xOver = platforms.includes("x") && [...caption].length > 280;
  const needsVideo = isVideoKind && !(media?.mime.startsWith("video/"));
  const tiktokOk = !platforms.includes("tiktok") || consent;
  const canSave = !!media && platforms.length > 0 && !busy && !(isVideoKind && needsVideo);
  const canApprove = canSave && issues.length === 0 && !xOver && tiktokOk;

  function pickKind(k: PostKind) {
    setKind(k); setPlatforms(defaults(k)); setMedia(null); setPhoto(null); setSteps([]);
    const first = TPL_FOR[k][0]; setTplId(first); setFields(DEFAULTS[first] ?? {});
    setMode(k === "reel" || k === "video" ? "upload" : "template");
  }
  function pickTpl(id: string) { setTplId(id); setFields({ ...(DEFAULTS[id] ?? {}) }); setMedia(null); }
  const toggle = (p: Platform) => setPlatforms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  async function upload(file: File, asPhoto = false) {
    setBusy("upload"); setMsg(null);
    try {
      const fd = new FormData(); fd.set("file", file);
      const r = await fetch("/api/media", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message ?? t("err_generic"));
      if (asPhoto) setPhoto(j.media); else setMedia(j.media);
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); } finally { setBusy(""); }
  }
  async function render() {
    setBusy("render"); setMsg(null);
    try {
      const r = await fetch("/api/render", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ templateId: tplId, fields, photoMediaId: photo?.id }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message ?? t("err_generic"));
      setMedia(j.media);
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); } finally { setBusy(""); }
  }
  async function save(approve: boolean) {
    setBusy("save"); setMsg(null);
    try {
      const mediaIds = [media!.id];
      const r = await fetch("/api/posts", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, caption: kind === "story" ? "" : caption, platforms, mediaIds, scheduledAt: riyadhToIso(day, time), approve, campaignId: campaignId || null }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message ?? t("err_generic"));
      router.push(`/posts/${j.post.id}?saved=${approve ? "approved" : "draft"}`);
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); setBusy(""); }
  }

  /** Drop a file: format, networks, best time, caption and hashtags are filled in. */
  async function autopilot(file: File) {
    if (!/^(image\/(png|jpeg|webp)|video\/(mp4|quicktime))$/.test(file.type)) { setMsg({ kind: "bad", text: L(["استخدم فيديو MP4 أو MOV، أو صورة PNG أو JPG", "Use an MP4/MOV video or a PNG/JPG photo"]) }); return; }
    setMsg(null); setIdeas([]); setSteps([]);
    const isVid = file.type.startsWith("video/");
    const step = (key: string, label: string, state: Step["state"]) => setSteps((cur) => [...cur.filter((x) => x.key !== key), { key, label, state }]);
    step("up", L(["جارٍ الرفع…", "Uploading…"]), "busy");
    const info = await readFile(file);
    const tall = info.h > info.w * 1.05, story = !isVid && info.h > 0 && info.h / Math.max(1, info.w) > 1.6;
    const k: PostKind = isVid ? (tall || !info.w ? "reel" : "video") : story ? "story" : "post";
    const nets = defaults(k);
    setKind(k); setPlatforms(nets); setMode("upload"); setPhoto(null); setMedia(null);
    const first = TPL_FOR[k][0]; setTplId(first); setFields(DEFAULTS[first] ?? {});
    step("kind", `${L(["النوع:", "Format:"])} ${t(`k_${k}` as "k_post")}`, "done");
    step("net", nets.length ? nets.map((p) => PLABEL[p]).join(" · ") : L(["لا توجد حسابات متصلة", "No connected accounts"]), nets.length ? "done" : "skip");
    if (best[0]) { setDay(best[0].day); setTime(best[0].time); step("time", `${L(["أفضل وقت:", "Best time:"])} ${best[0].label}`, "done"); }
    else step("time", L(["الساعة القادمة (لا توجد بيانات أوقات بعد)", "Next hour (no best-time data yet)"]), "done");
    const uploading = upload(file).then(() => step("up", L(["تم الرفع", "Uploaded"]), "done"));
    if (k === "story") { setCaption(""); await uploading; return; }
    setCaption(addTags("", autoTags));
    if (hasAi && info.frames.length) {
      step("cap", L(["Claude يشاهد الفيديو ويكتب النص والوسوم…", "Claude is watching and writing the caption and hashtags…"]), "busy");
      try {
        const r = await fetch("/api/ai/post-kit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: k, idea, frames: info.frames }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.message ?? t("err_generic"));
        const tags = [...autoTags, ...(j.hashtags ?? [])];
        setCaption(addTags(j.captions?.[0] ?? "", tags));
        setIdeas(j.captions ?? []);
        step("cap", L(["النص والوسوم جاهزة. راجعها ثم اضغط جدولة", "Caption and hashtags ready. Check them, then Schedule"]), "done");
      } catch (e) { step("cap", (e as Error).message, "skip"); }
    } else {
      step("cap", hasAi ? L(["تعذّرت قراءة الفيديو؛ اكتب النص", "Couldn't read the video; write the caption"]) : L(["أضفنا الوسوم. النص التلقائي يحتاج مفتاح Anthropic في الإعدادات", "Hashtags added. Auto-captions need the Anthropic key in Settings"]), "skip");
    }
    await uploading;
  }
  function onDrop(e: React.DragEvent) {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files?.[0]; if (f) void autopilot(f);
  }
  async function saveSetsNow() {
    const next = draftSets.map((d) => ({ name: d.name.trim(), tags: parseTags(d.tags), auto: d.auto })).filter((d) => d.name && d.tags.length);
    const r = await fetch("/api/hashtags", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ sets: next }) });
    const j = await r.json();
    if (!r.ok) { setMsg({ kind: "bad", text: j.message ?? t("err_generic") }); return; }
    setSets(j.sets); setEditSets(false);
  }
  // Saved posting times: same weekday + hour, the date moves to the next one coming up.
  async function saveSlotList(next: Slot[]) {
    const r = await fetch("/api/slots", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ slots: next }) });
    const j = await r.json();
    if (!r.ok) { setMsg({ kind: "bad", text: j.message ?? t("err_generic") }); return; }
    setSlots(j.slots);
  }
  const ordered = steps.slice().sort((a, b) => STEP_ORDER.indexOf(a.key) - STEP_ORDER.indexOf(b.key));

  async function getIdeas() {
    setIdeaBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/ai/captions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, idea }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message ?? t("err_generic"));
      setIdeas(j.captions ?? []);
    } catch (e) { setMsg({ kind: "bad", text: (e as Error).message }); } finally { setIdeaBusy(false); }
  }
  function addUtm() {
    try {
      const u = new URL(utmUrl.trim());
      const src = platforms[0] ?? "social";
      u.searchParams.set("utm_source", src); u.searchParams.set("utm_medium", "social");
      if (utmCamp.trim()) u.searchParams.set("utm_campaign", utmCamp.trim().toLowerCase().replace(/\s+/g, "_"));
      setCaption((c) => `${c.trim()}${c.trim() ? "\n" : ""}${u.toString()}`); setUtmOpen(false); setUtmUrl("");
    } catch { setMsg({ kind: "bad", text: L(["الرابط غير صحيح", "That link doesn't look right"]) }); }
  }

  const frame = kind === "post" ? (tplId === "x-card" && mode === "template" ? "wide" : "feed") : "";
  return (
    <div className="compose" onDragOver={(e) => { e.preventDefault(); if (!dragging) setDragging(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }} onDrop={onDrop}>
      <div className="stack">
        <label className={`drop${dragging ? " over" : ""}${steps.length ? " done" : ""}`}>
          <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime" onChange={(e) => { const f = e.target.files?.[0]; if (f) void autopilot(f); e.target.value = ""; }} />
          <span className="drop-icon"><Icon name="upload" /></span>
          <span className="drop-text">
            <b>{steps.length ? L(["أسقط ملفًا آخر للبدء من جديد", "Drop another file to start over"]) : L(["اسحب فيديو أو صورة هنا", "Drop a video or photo here"])}</b>
            <small>{L(["نختار النوع والحسابات وأفضل وقت، ونكتب النص والوسوم. أنت تراجع وتضغط جدولة.", "We pick the format, accounts and best time, and write the caption and hashtags. You check and press Schedule."])}</small>
          </span>
        </label>
        {ordered.length > 0 && (
          <ol className="autopilot" aria-live="polite">
            {ordered.map((s) => <li key={s.key} className={s.state}><span className="dot">{s.state === "done" ? <Icon name="check" size="sm" /> : s.state === "busy" ? <span className="spin" /> : <Icon name="alert" size="sm" />}</span>{s.label}</li>)}
          </ol>
        )}
        <section className="panel stack">
          <div className="field"><span>{t("kind")}</span>
            <div className="pick" role="group">{KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => pickKind(k)}>{t(`k_${k}` as "k_post")}</button>)}</div>
          </div>
          <div className="field"><span>{t("platforms")}</span>
            <div className="pick" role="group">
              {PLATFORMS.map((p) => {
                const ok = allowed.includes(p) && usable.includes(p);
                return <button key={p} type="button" aria-pressed={platforms.includes(p)} aria-disabled={!ok} disabled={!ok} onClick={() => toggle(p)} title={usable.includes(p) ? undefined : t("not_connected_hint")}><Icon name={p} size="sm" />{PLABEL[p]}</button>;
              })}
            </div>
            {platforms.includes("snapchat") && manual.includes("snapchat") && <small>{t("snap_note")}</small>}
          </div>
        </section>

        {!(steps.length > 0 && mode === "upload") && <section className="panel stack">
          <div className="field"><span>{t("visual")}</span>
            <div className="segmented" role="tablist" style={{ ["--n" as string]: isVideoKind ? 1 : 2, ["--i" as string]: isVideoKind || mode === "template" ? 0 : 1, width: "max-content" }}>
              {!isVideoKind && <button type="button" role="tab" aria-pressed={mode === "template"} onClick={() => { setMode("template"); setMedia(null); }}>{t("template")}</button>}
              <button type="button" role="tab" aria-pressed={mode === "upload"} onClick={() => { setMode("upload"); setMedia(null); }}>{t("upload")}</button>
            </div>
          </div>
          {mode === "template" ? (
            <>
              <div className="tpl-grid">
                {TPL_FOR[kind].map((id) => {
                  const m = templates.find((x) => x.id === id)!;
                  return <button key={id} type="button" className="tpl" aria-pressed={tplId === id} onClick={() => pickTpl(id)}><span className={`sw ${m.ground}`} />{L(TPL_NAME[id])}</button>;
                })}
              </div>
              <div className="grid2">
                {tpl.fields.map((f) => (
                  <label key={f} className="field" style={f === "body" || f === "question" || f === "statement" ? { gridColumn: "1 / -1" } : undefined}>
                    <span>{L(FIELD[f] ?? [f, f])}</span>
                    {f === "body" ? <textarea className="textarea" style={{ minHeight: 90 }} value={fields[f] ?? ""} onChange={(e) => setFields({ ...fields, [f]: e.target.value })} />
                      : <input className="input" value={fields[f] ?? ""} onChange={(e) => setFields({ ...fields, [f]: e.target.value })} />}
                  </label>
                ))}
                {tpl.ground === "photo" && (
                  <div className="field" style={{ gridColumn: "1 / -1" }}><span>{t("choose_file")}</span>
                    <FileDrop accept="image/png,image/jpeg,image/webp" onFile={(f) => upload(f, true)} title={t("drop_title")} hint={t("drop_photo")} busy={busy === "upload"} busyText={t("uploading")} />
                  </div>
                )}
              </div>
              <div className="actions-bar"><button type="button" className="btn dark" onClick={render} disabled={!!busy}><Icon name="image" size="sm" />{busy === "render" ? t("rendering") : t("render")}</button></div>
            </>
          ) : (
            <div className="field"><span>{t("choose_file")}</span>
              <FileDrop key={kind} accept={isVideoKind ? "video/mp4,video/quicktime" : "image/png,image/jpeg,image/webp,video/mp4,video/quicktime"} onFile={(f) => upload(f)}
                title={t("drop_title")} hint={t(isVideoKind ? "drop_video" : "drop_any")} busy={busy === "upload"} busyText={t("uploading")} />
            </div>
          )}
        </section>}

        <section className="panel stack">
          {kind === "story" ? <p className="muted">{t("story_no_caption")}</p> : (
            <label className="field"><span>{t("caption")}</span>
              <textarea className="textarea" value={caption} onChange={(e) => setCaption(e.target.value)} dir="auto" />
              {platforms.includes("x") && <span className={`counter num${xOver ? " over" : ""}`}>{[...caption].length} / 280 · {t("x_limit")}</span>}
            </label>
          )}
          {kind !== "story" && (
            <div className="tags-pick">
              <div className="tags-head"><small className="muted"><Icon name="tag" size="sm" />{L(["وسوم سريعة", "Quick hashtags"])}</small>
                <button type="button" className="link-btn" onClick={() => { setDraftSets(sets.map((s) => ({ name: s.name, tags: s.tags.join(" "), auto: s.auto }))); setEditSets((v) => !v); }}>{editSets ? L(["إغلاق", "Close"]) : L(["تعديل المجموعات", "Edit sets"])}</button>
              </div>
              <div className="chip-row">
                {sets.map((s) => (
                  <button type="button" key={s.name} className="chip set" aria-pressed={s.tags.every((x) => hasTag(caption, x))} title={s.tags.join(" ")} onClick={() => setCaption((c) => toggleSet(c, s.tags))}>
                    {s.auto && <Icon name="sparkle" size="sm" />}{s.name}<span className="n num">{s.tags.length}</span>
                  </button>
                ))}
              </div>
              {topTags.length > 0 && (
                <div className="chip-row">
                  <small className="muted from-posts">{L(["من منشوراتك:", "From your posts:"])}</small>
                  {topTags.map((x) => <button type="button" key={x.tag} className="chip ghost" dir="auto" aria-pressed={hasTag(caption, x.tag)} title={L([`في ${x.posts} منشورات`, `In ${x.posts} posts`])} onClick={() => setCaption((c) => toggleSet(c, [x.tag]))}>{x.tag}</button>)}
                </div>
              )}
              {editSets && (
                <div className="set-editor">
                  {draftSets.map((d, i) => (
                    <div key={i} className="set-row">
                      <input className="input" dir="auto" value={d.name} placeholder={L(["الاسم", "Name"])} onChange={(e) => setDraftSets((cur) => cur.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                      <input className="input" dir="auto" value={d.tags} placeholder="#قهوة #ديناصور" onChange={(e) => setDraftSets((cur) => cur.map((x, j) => (j === i ? { ...x, tags: e.target.value } : x)))} />
                      <label className="check" title={L(["يُضاف تلقائيًا لكل منشور", "Added to every post automatically"])}><input type="checkbox" checked={d.auto} onChange={(e) => setDraftSets((cur) => cur.map((x, j) => (j === i ? { ...x, auto: e.target.checked } : x)))} />{L(["تلقائي", "Auto"])}</label>
                      <button type="button" className="btn quiet" aria-label={L(["حذف", "Delete"])} onClick={() => setDraftSets((cur) => cur.filter((_, j) => j !== i))}><Icon name="close" size="sm" /></button>
                    </div>
                  ))}
                  <div className="actions-bar">
                    <button type="button" className="btn quiet" onClick={() => setDraftSets((cur) => [...cur, { name: "", tags: tagsIn(caption).join(" "), auto: false }])}><Icon name="plus" size="sm" />{L(["مجموعة جديدة", "New set"])}</button>
                    <button type="button" className="btn dark" onClick={saveSetsNow}>{t("save")}</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {kind !== "story" && (
            <div className="assist">
              <div className="assist-row">
                <input className="input" value={idea} onChange={(e) => setIdea(e.target.value)} dir="auto" placeholder={L(["فكرة المنشور (اختياري)… مثل: افتتاح مقهى في الخبر", "Post idea (optional)… e.g. new café in Khobar"])} />
                <button type="button" className="btn" onClick={getIdeas} disabled={ideaBusy || !hasAi} title={hasAi ? undefined : L(["أضف مفتاح Anthropic في الإعدادات", "Add the Anthropic key in Settings"])}><Icon name="sparkle" size="sm" />{ideaBusy ? "…" : L(["اقترح نصوصًا", "Suggest captions"])}</button>
                <button type="button" className="btn quiet" onClick={() => setUtmOpen((v) => !v)}><Icon name="link" size="sm" />{L(["رابط متتبَّع", "Tracked link"])}</button>
              </div>
              {!hasAi && <small className="muted">{L(["اقتراحات النصوص تعمل بعد إضافة مفتاح Anthropic في الإعدادات.", "Caption ideas work once the Anthropic key is added in Settings."])}</small>}
              {ideas.length > 0 && <div className="ideas">{ideas.map((c, i) => <button type="button" key={i} className="idea" dir="auto" onClick={() => setCaption((cur) => addTags(c, tagsIn(cur)))}>{c}</button>)}</div>}
              {utmOpen && (
                <div className="assist-row">
                  <input className="input" dir="ltr" value={utmUrl} onChange={(e) => setUtmUrl(e.target.value)} placeholder="https://…" />
                  <input className="input" dir="auto" value={utmCamp} onChange={(e) => setUtmCamp(e.target.value)} placeholder={L(["اسم الحملة", "Campaign name"])} />
                  <button type="button" className="btn" onClick={addUtm} disabled={!utmUrl.trim()}>{L(["أضف للنص", "Add to caption"])}</button>
                </div>
              )}
            </div>
          )}
          {issues.length > 0
            ? <div className="alert bad" role="status"><Icon name="alert" size="sm" /><div>{t("evergreen_block")}<div className="issues">{[...new Set(issues.map((i) => i.match))].map((m) => <mark key={m}>{m}</mark>)}</div></div></div>
            : <div className="alert ok"><Icon name="check" size="sm" />{t("evergreen_ok")}</div>}
          <div className="grid2">
            <div className="field"><span>{t("date")}</span><DatePicker lang={lang} value={day} onChange={setDay} min={new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)} /></div>
            <div className="field"><span>{t("time")}</span><TimePicker lang={lang} value={time} onChange={setTime} /></div>
          </div>
          {(() => {
            const cur: Slot = { wd: weekdayOf(day), time };
            const saved = slots.some((s) => s.wd === cur.wd && s.time === cur.time);
            return (
              <div className="best-chips slot-chips"><small className="muted"><Icon name="clock" size="sm" />{L(["أوقاتك المحفوظة:", "Saved times:"])}</small>
                {slots.map((s) => (
                  <span key={`${s.wd}${s.time}`} className="slot-chip">
                    <button type="button" className="chip ghost" aria-pressed={s.wd === cur.wd && s.time === time} title={nextDate(s)} onClick={() => { setDay(nextDate(s)); setTime(s.time); }}>{slotLabel(s, lang)}</button>
                    <button type="button" className="slot-x" aria-label={L(["حذف الوقت", "Remove this time"])} title={L(["حذف", "Remove"])} onClick={() => saveSlotList(slots.filter((x) => x !== s))}><Icon name="close" size="sm" /></button>
                  </span>
                ))}
                {!saved && <button type="button" className="chip ghost slot-add" onClick={() => saveSlotList([...slots, cur])}><Icon name="plus" size="sm" />{L(["احفظ", "Save"])} {slotLabel(cur, lang)}</button>}
              </div>
            );
          })()}
          {best.length > 0 && (
            <div className="best-chips"><small className="muted"><Icon name="sparkle" size="sm" />{L(["أفضل أوقاتك:", "Your best times:"])}</small>
              {best.map((b) => <button type="button" key={b.label} className="chip ghost" aria-pressed={day === b.day && time === b.time} onClick={() => { setDay(b.day); setTime(b.time); }}>{b.label}</button>)}
            </div>
          )}
          {campaigns.length > 0 && (
            <div className="field"><span>{L(["الحملة", "Campaign"])}</span>
              <Pick label={L(["الحملة", "Campaign"])} icon="flag" value={String(campaignId)} onChange={(v) => setCampaignId(v ? Number(v) : "")}
                options={[{ value: "", label: L(["بدون حملة", "No campaign"]) }, ...campaigns.map((c) => ({ value: String(c.id), label: c.name }))]} />
            </div>
          )}
          {platforms.includes("tiktok") && <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t("tiktok_consent")}</label>}
          {msg && <p className={`alert ${msg.kind}`} role="alert">{msg.text}</p>}
          <div className="actions-bar">
            <button type="button" className="btn primary" disabled={!canApprove} onClick={() => save(true)}><Icon name="check" size="sm" />{L(["جدولة", "Schedule"])}</button>
            <button type="button" className="btn" disabled={!canSave} onClick={() => save(false)}>{t("save_draft")}</button>
          </div>
        </section>
      </div>

      <aside className="preview" aria-live="polite">
        <div className={`phone ${frame}`}>
          <div className="screen">
            {media ? (media.mime.startsWith("video/") ? <video src={`/media/${media.id}`} controls playsInline muted /> : <img src={`/media/${media.id}`} alt="" />)
              : <div className="ph"><img src="/brand/06-thinking.png" alt="" /><span>{mode === "template" ? t("render") : t("choose_file")}</span></div>}
          </div>
        </div>
        <div className="chips">{platforms.map((p) => <span key={p} className="chip"><Icon name={p} size="sm" />{PLABEL[p]}</span>)}</div>
      </aside>
    </div>
  );
}
