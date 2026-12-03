"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import { useConfirm } from "./Confirm";
import { postAction } from "./TicketActions";

export function ReviewRail({ postId, version, blocked, hasTikTok, labels }: { postId: string; version: number; blocked: boolean; hasTikTok: boolean; labels: { approve: string; edit: string; consent: string; err: string; cancel: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [ask, dialog] = useConfirm();
  async function approve() {
    if (hasTikTok && !(await ask({ title: labels.approve, body: labels.consent, ok: labels.approve, cancel: labels.cancel, art: "/brand/05-celebrate.png" }))) return;
    setBusy(true); setErr("");
    try { await postAction(postId, { action: "approve", version }); setDone(true); router.refresh(); }
    catch (e) { setErr((e as Error).message || labels.err); }
    finally { setBusy(false); }
  }
  return (
    <div className="rv-rail">
      {dialog}
      {err && <p className="rv-err" role="alert">{err}</p>}
      <div><button className="go" onClick={approve} disabled={busy || blocked || done} aria-label={labels.approve}><Icon name="check" /></button><small>{labels.approve}</small></div>
      <div><Link href={`/posts/${postId}`} aria-label={labels.edit}><Icon name="edit" /></Link><small>{labels.edit}</small></div>
    </div>
  );
}
