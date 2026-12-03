"use client";
// Our own "are you sure?" box, in place of the browser's confirm()/alert() (owner's rule: no default controls).
// const [ask, dialog] = useConfirm();  ...  if (!(await ask({ title, ok, cancel, danger: true }))) return;  ...  render {dialog}
import { useCallback, useEffect, useRef, useState } from "react";

export type ConfirmOpts = { title: string; body?: string; ok: string; cancel?: string; danger?: boolean; art?: string };

export function useConfirm() {
  const [req, setReq] = useState<{ opts: ConfirmOpts; resolve: (v: boolean) => void } | null>(null);
  const ask = useCallback((opts: ConfirmOpts) => new Promise<boolean>((resolve) => setReq({ opts, resolve })), []);
  const dialog = req ? <ConfirmBox {...req.opts} onDone={(v) => { req.resolve(v); setReq(null); }} /> : null;
  return [ask, dialog] as const;
}

function ConfirmBox({ title, body, ok, cancel, danger, art = "/brand/06-thinking.png", onDone }: ConfirmOpts & { onDone: (v: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  // showModal() puts the dialog in the top layer, above everything, wherever it sits in the page.
  return (
    <dialog ref={ref} className="cdialog" aria-labelledby="cd-title"
      onCancel={(e) => { e.preventDefault(); onDone(false); }}
      onClick={(e) => { if (e.target === ref.current) onDone(false); }}>
      <div className="cd-box">
        <img src={art} alt="" />
        <h2 id="cd-title" dir="auto">{title}</h2>
        {body && <p dir="auto">{body}</p>}
        <div className="cd-act">
          {cancel !== undefined && <button type="button" className="btn" onClick={() => onDone(false)}>{cancel}</button>}
          <button type="button" className={`btn primary${danger ? " bad" : ""}`} autoFocus onClick={() => onDone(true)}>{ok}</button>
        </div>
      </div>
    </dialog>
  );
}
