"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";

type Item =
  | { kind: "reconnect" }
  | { kind: "approve" | "manual" | "failed" | "missed"; postId: string; version: number; platform?: string; mediaId?: string };
type L = { review: string; share: string; done: string; publish: string; fix: string; open: string; err: string };

export async function postAction(id: string, body: Record<string, unknown>) {
  const r = await fetch(`/api/posts/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { message?: string }).message ?? "error");
  return r.json();
}

/** Opens the phone's share sheet with the post's media (pick Snapchat there). Falls back to downloading the file. */
export async function shareMedia(mediaId: string) {
  const res = await fetch(`/media/${mediaId}`);
  const blob = await res.blob();
  const ext = blob.type.includes("mp4") ? "mp4" : blob.type.includes("quicktime") ? "mov" : blob.type.includes("jpeg") ? "jpg" : "png";
  const file = new File([blob], `dinasor.${ext}`, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
}

export function TicketActions({ item, canEdit, isAdmin, labels }: { item: Item; canEdit: boolean; isAdmin: boolean; labels: L }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr("");
    try { await fn(); router.refresh(); } catch (e) { setErr((e as Error).message || labels.err); } finally { setBusy(false); }
  };

  if (item.kind === "reconnect") return <div className="t-act">{isAdmin && <Link href="/settings" className="btn primary sm"><Icon name="link" size="sm" />{labels.fix}</Link>}</div>;
  if (!canEdit) return <div className="t-act"><Link href={`/posts/${item.postId}`} className="btn sm">{labels.open}</Link></div>;
  return (
    <div className="t-act">
      {item.kind === "approve" && <Link href={`/posts/${item.postId}`} className="btn primary sm">{labels.review}</Link>}
      {item.kind === "manual" && <>
        {item.mediaId && <button className="btn sm" disabled={busy} onClick={() => shareMedia(item.mediaId!).catch(() => {})}><Icon name="share" size="sm" />{labels.share}</button>}
        <button className="btn primary sm" disabled={busy} onClick={() => run(() => postAction(item.postId, { action: "manual_done", platform: item.platform }))}><Icon name="check" size="sm" />{labels.done}</button>
      </>}
      {(item.kind === "failed" || item.kind === "missed") && <>
        <Link href={`/posts/${item.postId}`} className="btn sm">{labels.open}</Link>
        <button className="btn primary sm" disabled={busy} onClick={() => run(() => postAction(item.postId, { action: "publish_now" }))}><Icon name="send" size="sm" className="flip" />{labels.publish}</button>
      </>}
      {err && <span className="sr" role="alert">{err}</span>}
    </div>
  );
}
