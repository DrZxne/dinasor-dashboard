// Background jobs that ride the scheduler's 1-minute tick. Each runs at most once per slot (stored in settings).
import type { Db } from "./db";
import type { Config } from "./config";
import { getSetting, setSetting } from "./repo";
import { getCred } from "./connect";
import { claudeAi } from "./ai";
import { zernioApi } from "./zernio-api";
import { syncInbox, inboxWaiting } from "./inbox";
import { snapshotMetrics, importLibrary, tagLibrary, weeklyReport } from "./insights";
import { syncAccountDaily, warmReach } from "./account-daily";
import { generatePlan, nextWeekStart } from "./plan";
import { backupNow } from "./backup";
import { notifyAll, postSlack } from "./notify";
import { alertInbox } from "./alerts";
import { lines } from "./lines";
import { syncCafes } from "./cafes";
import { needsYou } from "./repo";

const riyadh = (now: Date) => { const r = new Date(now.getTime() + 3 * 3600_000); return { day: r.toISOString().slice(0, 10), hour: r.getUTCHours(), minute: r.getUTCMinutes(), dow: r.getUTCDay() }; };

/** Run `fn` once per `slot` (e.g. "2026-12-01"). A failed run is retried 10 minutes later, not skipped. */
async function once(db: Db, key: string, slot: string, fn: () => Promise<unknown>) {
  if (getSetting(db, `job_${key}`) === slot) return;
  const failedAt = Number(getSetting(db, `job_${key}_failed`) ?? 0);
  if (Date.now() - failedAt < 10 * 60_000) return;
  try { await fn(); setSetting(db, `job_${key}`, slot); setSetting(db, `job_${key}_failed`, null); }
  catch (e) { setSetting(db, `job_${key}_failed`, String(Date.now())); console.error(`[job ${key}]`, e); }
}
/** Run `fn` when at least `everyMs` passed since its last run. */
async function every(db: Db, key: string, everyMs: number, now: Date, fn: () => Promise<unknown>) {
  const last = Number(getSetting(db, `job_${key}`) ?? 0);
  if (now.getTime() - last < everyMs) return;
  setSetting(db, `job_${key}`, String(now.getTime()));
  try { await fn(); } catch (e) { console.error(`[job ${key}]`, e); }
}

export async function runJobs(db: Db, cfg: Config, now = new Date()): Promise<void> {
  const key = getCred(db, cfg, "zernio_api_key");
  const z = key ? zernioApi(key) : null;
  const ai = claudeAi(getCred(db, cfg, "anthropic_api_key"));
  const t = riyadh(now);

  if (z) {
    await every(db, "inbox", 2 * 60_000, now, async () => {
      await syncInbox(db, z, ai, now);
      // Only what needs a person (complaints, money, partners, press, handed-over chats). Praise stays quiet.
      await alertInbox(db);
    });
    await every(db, "metrics", 60 * 60_000, now, async () => {
      await snapshotMetrics(db, z, now);
      // The accounts' own daily views (TikTok/Instagram) and Instagram's people reached: what the apps show.
      const r = await syncAccountDaily(db, z, now);
      for (const e of r.errors) console.error(`[account-daily] ${e}`);
      await warmReach(db, z, now);
    });
    await once(db, "library", t.day, async () => {
      // A full year back (Zernio's longest range): older posts count toward the accounts' totals too.
      await importLibrary(db, z, new Date(now.getTime() - 364 * 864e5).toISOString().slice(0, 10), now);
      if (ai) await tagLibrary(db, ai);
    });
  }
  // Partner cafés from the team's Google Sheet, every hour.
  await every(db, "cafes", 60 * 60_000, now, async () => {
    try { await syncCafes(db); } catch (e) { setSetting(db, "cafes_sync_error", (e as Error).message); throw e; }
  });
  // Once a day from 3 AM, or as soon as the PC is on after that (it was skipped whenever the PC slept at 3).
  if (t.hour >= 3) await once(db, "backup", t.day, async () => { const b = backupNow(db, cfg.dataDir, now); console.log(`[backup] ${b.file}`); });
  if (t.hour === 9) await once(db, "brief", t.day, async () => {
    const n = needsYou(db).length + inboxWaiting(db);
    if (n) await notifyAll(db, { title: "ديناصور · صباح الخير ☕", body: `${n} أشياء تحتاجك اليوم`, url: "/", tag: "brief" });
  });
  if (t.dow === 0 && t.hour === 19 && t.minute < 30) await once(db, "report", t.day, async () => weeklyReport(db, ai, t.day, now));
  if (t.dow === 0 && t.hour === 20 && ai) await once(db, "plan", t.day, async () => {
    const usable = lines().filter((l) => l.state === "on" || l.state === "hand").map((l) => l.platform);
    const p = await generatePlan(db, cfg, ai, nextWeekStart(now), null, usable, now);
    await notifyAll(db, { title: "ديناصور · خطة الأسبوع جاهزة", body: `${p.items.length} عنصر بانتظار اعتمادك`, url: "/plan", tag: "plan" });
  });
}

/** Failed posts → Slack alert (if a webhook is set) and a push. Called by the scheduler after each run. */
export async function alertFailures(db: Db, failed: number): Promise<void> {
  if (!failed) return;
  const msg = `${failed} منشور تعذّر نشره — افتح اللوحة`;
  await notifyAll(db, { title: "ديناصور · تعذّر النشر", body: msg, url: "/", tag: "failed" }).catch(() => 0);
  const hook = getSetting(db, "slack_webhook");
  if (hook) await postSlack(hook, `⚠️ Dinasor: ${failed} post(s) failed to publish.`).catch(() => {});
}
