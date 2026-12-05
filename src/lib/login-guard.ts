// Slows down PIN guessing. Per name: 5 wrong in a minute → wait; 10 wrong in a day → that name is locked for an hour
// and the admins get a phone alert. Across all names: 30 wrong in 10 minutes → everyone waits 10 minutes (stops name-spraying).
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const byName = new Map<string, number[]>();
let all: number[] = [];

export type Verdict = { ok: true } | { ok: false; retryAfterSec: number; reason: "slow_down" | "locked" | "busy" };

export function checkLogin(name: string, now = Date.now()): Verdict {
  all = all.filter((t) => now - t < 10 * MIN);
  if (all.length >= 30) return { ok: false, retryAfterSec: Math.ceil((all[0] + 10 * MIN - now) / 1000), reason: "busy" };
  const mine = (byName.get(name) ?? []).filter((t) => now - t < DAY);
  byName.set(name, mine);
  if (mine.length >= 10) {
    const until = mine[mine.length - 1] + HOUR;
    if (now < until) return { ok: false, retryAfterSec: Math.ceil((until - now) / 1000), reason: "locked" };
  }
  const lastMin = mine.filter((t) => now - t < MIN);
  if (lastMin.length >= 5) return { ok: false, retryAfterSec: Math.ceil((lastMin[0] + MIN - now) / 1000), reason: "slow_down" };
  return { ok: true };
}

/** Records a wrong PIN. True when this one just locked the name (send the alert once). */
export function failLogin(name: string, now = Date.now()): boolean {
  const mine = [...(byName.get(name) ?? []).filter((t) => now - t < DAY), now];
  byName.set(name, mine); all.push(now);
  return mine.length === 10;
}
export function passLogin(name: string): void { byName.delete(name); }
export function resetGuard(): void { byName.clear(); all = []; }
