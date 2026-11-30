import { runtime } from "./runtime";
import { runDue, recoverInterrupted, buildPublishers } from "./scheduler";

export const TICK_MS = 60_000;

/** Runs once at boot, then every minute. A tick never overlaps the previous one. */
export function startScheduler(): () => void {
  const { db, cfg } = runtime();
  const interrupted = recoverInterrupted(db);
  if (interrupted) console.warn(`[scheduler] ${interrupted} target(s) were interrupted by a restart and marked failed`);
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const r = await runDue(db, cfg, buildPublishers(db, cfg), new Date());
      if (r.published || r.failed || r.retrying || r.missed || r.manual) console.log("[scheduler]", JSON.stringify(r));
    } catch (e) { console.error("[scheduler]", e); }
    finally { busy = false; }
  };
  void tick();
  const h = setInterval(tick, TICK_MS);
  return () => clearInterval(h);
}
