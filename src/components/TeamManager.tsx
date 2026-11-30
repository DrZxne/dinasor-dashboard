"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { translator, type Lang } from "@/lib/i18n";

type U = { id: string; name: string; role: "admin" | "editor" | "viewer"; status: "invited" | "active" | "disabled" };

function CopyLink({ url, label, done }: { url: string; label: string; done: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="copybox"><code>{url}</code>
      <button className="btn sm" type="button" onClick={async () => { await navigator.clipboard.writeText(url); setOk(true); setTimeout(() => setOk(false), 2000); }}><Icon name="copy" size="sm" />{ok ? done : label}</button>
    </div>
  );
}

export function TeamManager({ lang, me, isAdmin, users }: { lang: Lang; me: string; isAdmin: boolean; users: U[] }) {
  const t = translator(lang);
  const router = useRouter();
  const [name, setName] = useState("");
  const [role, setRole] = useState<U["role"]>("editor");
  const [invite, setInvite] = useState<{ name: string; url: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function req(url: string, method: string, body?: unknown) {
    setBusy(true); setErr("");
    try {
      const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message ?? t("err_generic"));
      router.refresh();
      return j;
    } catch (e) { setErr((e as Error).message); return null; } finally { setBusy(false); }
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const j = await req("/api/team", "POST", { name, role });
    if (j) { setInvite({ name, url: j.inviteUrl }); setName(""); }
  }
  async function relink(u: U) { const j = await req(`/api/team/${u.id}`, "POST"); if (j) setInvite({ name: u.name, url: j.inviteUrl }); }

  return (
    <div className="stack">
      {isAdmin && (
        <section className="panel stack">
          <h2>{t("add_person")}</h2>
          <form className="stack" onSubmit={add}>
            <label className="field"><span>{t("name")}</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} /></label>
            <div className="field"><span>{t("role")}</span>
              <div className="pick" role="radiogroup">
                {(["editor", "viewer", "admin"] as const).map((r) => (
                  <label key={r} title={t(`r_${r}_d`)}><input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} />{t(`r_${r}`)}</label>
                ))}
              </div>
              <small>{t(`r_${role}_d`)}</small>
            </div>
            <div className="actions-bar"><button className="btn primary" disabled={busy || !name.trim()}><Icon name="plus" size="sm" />{t("add_person")}</button></div>
          </form>
          {invite && (
            <div className="stack alert ok" style={{ display: "grid" }}>
              <b>{t("invite_ready", { name: invite.name })}</b>
              <CopyLink url={invite.url} label={t("copy")} done={t("copied")} />
              <small>{t("tailscale_note")}</small>
            </div>
          )}
          {err && <p className="alert bad" role="alert">{err}</p>}
        </section>
      )}
      <section className="panel">
        <h2>{t("team_title")}</h2>
        <div className="rows">
          {users.map((u) => (
            <div key={u.id} className="row">
              <div className="r-main">
                <span className="plat" style={{ borderRadius: "50%", fontWeight: 600 }}>{[...u.name][0]}</span>
                <div><b>{u.name}</b>{u.id === me && <span className="muted"> · {t("you")}</span>}
                  <div className="chips" style={{ marginTop: 4 }}>
                    <span className="chip">{t(`r_${u.role}`)}</span>
                    <span className={`chip ${u.status === "active" ? "published" : u.status === "disabled" ? "failed" : "pending"}`}><span className="dot" />{t(`u_${u.status}`)}</span>
                  </div>
                </div>
              </div>
              {isAdmin && (
                <div className="r-act">
                  <select className="select" style={{ minHeight: 34, width: "auto", paddingBlock: 4 }} value={u.role} disabled={busy} aria-label={t("role")}
                    onChange={(e) => req(`/api/team/${u.id}`, "PATCH", { role: e.target.value })}>
                    {(["admin", "editor", "viewer"] as const).map((r) => <option key={r} value={r}>{t(`r_${r}`)}</option>)}
                  </select>
                  {u.status !== "disabled" && <button className="btn sm" disabled={busy} onClick={() => relink(u)}><Icon name="link" size="sm" />{t("new_link")}</button>}
                  {u.status === "disabled"
                    ? <button className="btn sm" disabled={busy} onClick={() => req(`/api/team/${u.id}`, "PATCH", { status: "active" })}>{t("enable")}</button>
                    : <button className="btn sm quiet danger" disabled={busy} onClick={() => req(`/api/team/${u.id}`, "PATCH", { status: "disabled" })}>{t("disable")}</button>}
                </div>
              )}
            </div>
          ))}
        </div>
        {err && !isAdmin && <p className="alert bad">{err}</p>}
      </section>
    </div>
  );
}
