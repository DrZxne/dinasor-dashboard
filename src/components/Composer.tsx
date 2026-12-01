"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { translator, riyadhToIso, type Lang } from "@/lib/i18n";
import { findEvergreenIssues } from "@/lib/evergreen";
import { targetsFor, type Platform, type PostKind } from "@/lib/kinds";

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

export function Composer({ lang, templates, defaultDay, defaultTime, usable, campaigns = [], best = [], initialMedia = null, hasAi = false }: { lang: Lang; templates: TemplateMeta[]; defaultDay: string; defaultTime: string; usable: Platform[]; campaigns?: CampaignOpt[]; best?: BestSlot[]; initialMedia?: Media | null; hasAi?: boolean }) {
  const t = translator(lang);
  const L = (pair: [string, string]) => (lang === "ar" ? pair[0] : pair[1]);
  const router = useRouter();
  const [kind, setKind] = useState<PostKind>("story");
  const defaults = (k: PostKind) => targetsFor(k).filter((p) => usable.includes(p));
  const [platforms, setPlatforms] = useState<Platform[]>(defaults("story"));
  const [mode, setMode] = useState<"template" | "upload">(initialMedia ? "upload" : "template");
  const [tplId, setTplId] = useState("story-fact");
  const [fields, setFields] = useState<Record<string, string>>(DEFAULTS["story-fact"]);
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
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<"" | "render" | "upload" | "save">("");
  const [msg, setMsg] = useState<{ kind: "bad" | "ok"; text: string } | null>(null);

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
    setKind(k); setPlatforms(defaults(k)); setMedia(null); setPhoto(null);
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
    <div className="compose">
      <div className="stack">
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
            {platforms.includes("snapchat") && <small>{t("snap_note")}</small>}
          </div>
        </section>

        <section className="panel stack">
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
                  <label className="field" style={{ gridColumn: "1 / -1" }}><span>{t("choose_file")}</span>
                    <input className="input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0], true)} />
                  </label>
                )}
              </div>
              <div className="actions-bar"><button type="button" className="btn dark" onClick={render} disabled={!!busy}><Icon name="image" size="sm" />{busy === "render" ? t("rendering") : t("render")}</button></div>
            </>
          ) : (
            <label className="field"><span>{t("choose_file")}</span>
              <input className="input" type="file" accept={isVideoKind ? "video/mp4,video/quicktime" : "image/png,image/jpeg,image/webp,video/mp4,video/quicktime"} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              {busy === "upload" && <small>{t("uploading")}</small>}
            </label>
          )}
        </section>

        <section className="panel stack">
          {kind === "story" ? <p className="muted">{t("story_no_caption")}</p> : (
            <label className="field"><span>{t("caption")}</span>
              <textarea className="textarea" value={caption} onChange={(e) => setCaption(e.target.value)} dir="auto" />
              {platforms.includes("x") && <span className={`counter num${xOver ? " over" : ""}`}>{[...caption].length} / 280 · {t("x_limit")}</span>}
            </label>
          )}
          {kind !== "story" && (
            <div className="assist">
              <div className="assist-row">
                <input className="input" value={idea} onChange={(e) => setIdea(e.target.value)} dir="auto" placeholder={L(["فكرة المنشور (اختياري)… مثل: افتتاح مقهى في الخبر", "Post idea (optional)… e.g. new café in Khobar"])} />
                <button type="button" className="btn" onClick={getIdeas} disabled={ideaBusy || !hasAi} title={hasAi ? undefined : L(["أضف مفتاح Anthropic في الإعدادات", "Add the Anthropic key in Settings"])}><Icon name="sparkle" size="sm" />{ideaBusy ? "…" : L(["اقترح نصوصًا", "Suggest captions"])}</button>
                <button type="button" className="btn quiet" onClick={() => setUtmOpen((v) => !v)}><Icon name="link" size="sm" />{L(["رابط متتبَّع", "Tracked link"])}</button>
              </div>
              {!hasAi && <small className="muted">{L(["اقتراحات النصوص تعمل بعد إضافة مفتاح Anthropic في الإعدادات.", "Caption ideas work once the Anthropic key is added in Settings."])}</small>}
              {ideas.length > 0 && <div className="ideas">{ideas.map((c, i) => <button type="button" key={i} className="idea" dir="auto" onClick={() => setCaption(c)}>{c}</button>)}</div>}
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
            <label className="field"><span>{t("date")}</span><input className="input num" type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
            <label className="field"><span>{t("time")}</span><input className="input num" type="time" value={time} onChange={(e) => setTime(e.target.value)} step={300} /></label>
          </div>
          {best.length > 0 && (
            <div className="best-chips"><small className="muted"><Icon name="sparkle" size="sm" />{L(["أفضل أوقاتك:", "Your best times:"])}</small>
              {best.map((b) => <button type="button" key={b.label} className="chip ghost" aria-pressed={day === b.day && time === b.time} onClick={() => { setDay(b.day); setTime(b.time); }}>{b.label}</button>)}
            </div>
          )}
          {campaigns.length > 0 && (
            <label className="field"><span>{L(["الحملة", "Campaign"])}</span>
              <select className="select" value={campaignId} onChange={(e) => setCampaignId(e.target.value ? Number(e.target.value) : "")}>
                <option value="">{L(["بدون حملة", "No campaign"])}</option>
                {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          {platforms.includes("tiktok") && <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{t("tiktok_consent")}</label>}
          {msg && <p className={`alert ${msg.kind}`} role="alert">{msg.text}</p>}
          <div className="actions-bar">
            <button type="button" className="btn primary" disabled={!canApprove} onClick={() => save(true)}><Icon name="check" size="sm" />{t("approve")}</button>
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
