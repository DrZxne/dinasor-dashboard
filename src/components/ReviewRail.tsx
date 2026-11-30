"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import { postAction } from "./TicketActions";

export function ReviewRail({ postId, version, blocked, hasTikTok, labels }: { postId: string; version: number; blocked: boolean; hasTikTok: boolean; labels: { approve: string; edit: string; consent: string; err: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function approve() {
    if (hasTikTok && !confirm(labels.consent)) return;
    setBusy(true);
    try { await postAction(postId, { action: "approve", version }); setDone(true); router.refresh(); }
    catch (e) { alert((e as Error).message || labels.err); }
    finally { setBusy(false); }
  }
  return (
    <div className="rv-rail">
      <div><button className="go" onClick={approve} disabled={busy || blocked || done} aria-label={labels.approve}><Icon name="check" /></button><small>{labels.approve}</small></div>
      <div><Link href={`/posts/${postId}`} aria-label={labels.edit}><Icon name="edit" /></Link><small>{labels.edit}</small></div>
    </div>
  );
}
