"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { DatePicker } from "./DatePicker";
import { fmt, type Lang } from "@/lib/i18n";

const COLORS = ["#FFC425", "#CDA06A", "#8BA88A", "#E07A5F", "#6C8EBF", "#B07AA1"];
async function send(url: string, method: string, data: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message ?? "Something went wrong, try again");
  return j;
}

export function CampaignForm({ lang }: { lang: Lang }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(""); const [color, setColor] = useState(COLORS[0]);
  const [start, setStart] = useState(""); const [end, setEnd] = useState(""); const [goal, setGoal] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  if (!open) return <div className="actions-bar" style={{ marginBottom: 18 }}><button className="btn primary" onClick={() => setOpen(true)}><Icon name="plus" size="sm" />{L("حملة جديدة", "New campaign")}</button></div>;
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await send("/api/campaigns", "POST", { name, color, startDay: start || null, endDay: end || null, goal }); setOpen(false); setName(""); setGoal(""); router.refresh(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <form className="panel camp-form" onSubmit={save}>
      <h2>{L("حملة جديدة", "New campaign")}</h2>
      <div className="task-opts">
        <label className="field grow"><span>{L("الاسم", "Name")}</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} dir="auto" required /></label>
        <div className="field"><span>{L("من", "From")}</span><DatePicker lang={lang} value={start} onChange={setStart} clearable placeholder={L("اختياري", "Optional")} /></div>
        <div className="field"><span>{L("إلى", "To")}</span><DatePicker lang={lang} value={end} onChange={setEnd} clearable min={start || undefined} placeholder={L("اختياري", "Optional")} align="end" /></div>
      </div>
      <label className="field"><span>{L("الهدف (اختياري)", "Goal (optional)")}</span><input className="input" value={goal} onChange={(e) => setGoal(e.target.value)} dir="auto" placeholder={L("مثال: تنزيلات أكثر للتطبيق", "e.g. More app downloads")} /></label>
      <div className="field"><span>{L("اللون", "Colour")}</span>
        <div className="swatches">{COLORS.map((c) => <button type="button" key={c} aria-pressed={color === c} aria-label={c} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
      </div>
      {err && <p className="alert bad">{err}</p>}
      <div className="actions-bar"><button type="button" className="btn quiet" onClick={() => setOpen(false)}>{L("إلغاء", "Cancel")}</button><button className="btn primary" disabled={busy || !name.trim()}>{L("أنشئ", "Create")}</button></div>
    </form>
  );
}

export function ArchiveCampaign({ id, archived, lang }: { id: number; archived: boolean; lang: Lang }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  return <button className="btn" onClick={async () => { await send(`/api/campaigns/${id}`, "PATCH", { archived: !archived }); router.refresh(); }}>
    {archived ? L("أعد تفعيلها", "Unarchive") : L("أرشفة", "Archive")}</button>;
}

type Lib = { id: string; platform: string; caption: string; thumbnail: string | null; publishedAt: string | null; campaignId: number | null };
export function CampaignPosts({ campaignId, posts, lang }: { campaignId: number; posts: Lib[]; lang: Lang }) {
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  async function toggle(p: Lib) {
    setBusy(p.id);
    try { await send("/api/campaigns/assign", "POST", { remoteId: p.id, campaignId: p.campaignId === campaignId ? null : campaignId }); router.refresh(); } finally { setBusy(null); }
  }
  return (
    <section style={{ marginTop: 28 }}>
      <div className="section-title"><h2>{L("أضف منشورات منشورة", "Add published posts")}</h2></div>
      <ul className="pick-list panel">
        {posts.map((p) => (
          <li key={p.id}>
            <span className="pthumb">{p.thumbnail ? <img src={p.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <Icon name={p.platform} />}</span>
            <span className="pick-main"><span className="pcap" dir="auto">{p.caption || "—"}</span>
              <small className="muted"><Icon name={p.platform} size="sm" />{p.publishedAt ? fmt(lang, p.publishedAt, { day: "numeric", month: "short" }) : ""}</small></span>
            <button className={`btn sm ${p.campaignId === campaignId ? "primary" : ""}`} disabled={busy === p.id} onClick={() => toggle(p)}>
              {p.campaignId === campaignId ? <><Icon name="check" size="sm" />{L("ضمن الحملة", "In campaign")}</> : p.campaignId ? L("انقلها هنا", "Move here") : L("أضف", "Add")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
