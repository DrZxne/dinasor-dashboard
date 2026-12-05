import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type Db } from "@/lib/db";
import { saveAccount } from "@/lib/repo";
import { syncAccountDaily, accountViews, periodReach, cachedReach, periodDays, dayAdd, IG_DAYS_PER_RUN } from "@/lib/account-daily";
import { periodStats } from "@/lib/insights";
import { parseRange } from "@/lib/range";
import type { ZernioApi, ZInsights } from "@/lib/zernio-api";

const NOW = new Date("2026-12-04T09:00:00.000Z"); // 12:00 in Riyadh; yesterday = 2026-12-03
type Call = { platform: string; metrics: string[]; from: string; to: string; type: string };
let db: Db, calls: Call[];

function days(from: string, to: string) { const out: string[] = []; for (let d = from; d <= to; d = dayAdd(d, 1)) out.push(d); return out; }
function fakeZ(opt: { igViews?: (day: string) => number; reach?: number; fail?: boolean; ttMissing?: boolean } = {}): ZernioApi {
  return {
    accountInsights: async (platform: string, _id: string, metrics: string[], from: string, to: string, type: string): Promise<ZInsights> => {
      calls.push({ platform, metrics, from, to, type });
      if (opt.fail) throw new Error("Zernio: down");
      if (platform === "tiktok") {
        if (opt.ttMissing) return { metrics: {}, unavailableMetrics: [{ metric: "video_views", reason: "permission_missing" }] };
        return { metrics: { video_views: { values: days(from, to).map((date) => ({ date, value: 1000 })) }, profile_views: { values: days(from, to).map((date) => ({ date, value: 7 })) } } };
      }
      if (type === "time_series") return { metrics: { reach: { values: days(from, to).map((date) => ({ date, value: 50 })) } } };
      if (metrics[0] === "reach") return { metrics: { reach: { total: opt.reach ?? 1234 } } };
      return { metrics: { views: { total: opt.igViews ? opt.igViews(from) : 300 } } };
    },
  } as unknown as ZernioApi;
}

beforeEach(() => {
  db = openDb(":memory:"); calls = [];
  saveAccount(db, { platform: "instagram", handle: "dinasorapp", token: { accountId: "IG" }, status: "connected" });
  saveAccount(db, { platform: "tiktok", handle: "dinasorapp", token: { accountId: "TT" }, status: "connected" });
});

describe("daily account figures", () => {
  it("TikTok: a year back in 89-day calls, then only the recent days", async () => {
    const r = await syncAccountDaily(db, fakeZ(), NOW);
    expect(r.errors).toEqual([]);
    const tt = calls.filter((c) => c.platform === "tiktok");
    expect(tt.length).toBe(5);
    expect(tt[0].from).toBe("2025-12-04");
    expect(tt.at(-1)!.to).toBe("2026-12-03");
    for (const c of tt) expect(days(c.from, c.to).length).toBeLessThanOrEqual(89);
    expect((db.prepare("SELECT COUNT(*) n, SUM(views) v, SUM(profile_views) pv FROM account_daily WHERE platform='tiktok'").get() as { n: number; v: number; pv: number })).toEqual({ n: 365, v: 365_000, pv: 365 * 7 });

    calls = [];
    await syncAccountDaily(db, fakeZ(), new Date("2026-12-05T09:00:00.000Z"));
    const again = calls.filter((c) => c.platform === "tiktok");
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ from: "2026-11-30", to: "2026-12-04" });
  });

  it("Instagram: reach for 90 days in one call, views one day per call, newest first, capped per run", async () => {
    await syncAccountDaily(db, fakeZ(), NOW);
    const ig = calls.filter((c) => c.platform === "instagram");
    expect(ig[0]).toMatchObject({ type: "time_series", metrics: ["reach"], from: "2026-09-05", to: "2026-12-03" });
    const viewCalls = ig.filter((c) => c.metrics[0] === "views");
    expect(viewCalls).toHaveLength(IG_DAYS_PER_RUN);
    expect(viewCalls[0]).toMatchObject({ from: "2026-12-03", to: "2026-12-03", type: "total_value" });
    expect((db.prepare("SELECT COUNT(*) n FROM account_daily WHERE platform='instagram' AND reach IS NOT NULL").get() as { n: number }).n).toBe(90);

    calls = [];
    await syncAccountDaily(db, fakeZ(), NOW);
    const next = calls.filter((c) => c.platform === "instagram" && c.metrics[0] === "views").map((c) => c.from);
    // The 3 unsettled days again, then older days still missing.
    expect(next.slice(0, 4)).toEqual(["2026-12-03", "2026-12-02", "2026-12-01", "2026-11-13"]);
  });

  it("reports a platform that won't share its figures, and keeps going", async () => {
    const r = await syncAccountDaily(db, fakeZ({ ttMissing: true }), NOW);
    expect(r.errors).toEqual(["tiktok: video_views unavailable (permission_missing)"]);
    expect((db.prepare("SELECT COUNT(*) n FROM account_daily WHERE platform='instagram'").get() as { n: number }).n).toBeGreaterThan(0);
  });
});

describe("period numbers", () => {
  const lib = (id: string, platform: string, at: string, views: number) =>
    db.prepare("INSERT INTO library(remote_id,platform,published_at,caption,views,likes,comments,shares,saves,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)").run(id, platform, at, "", views, 1, 0, 0, 0, NOW.toISOString());
  const day = (d: string, platform: string, views: number) => db.prepare("INSERT INTO account_daily(day,platform,views) VALUES(?,?,?)").run(d, platform, views);

  it("views = what the account received (old posts included); posts-published views kept beside it", () => {
    for (const d of days("2026-11-01", "2026-12-03")) day(d, "tiktok", 100);
    lib("old", "tiktok", "2026-06-01T10:00:00.000Z", 50_000);
    lib("new", "tiktok", "2026-12-01T10:00:00.000Z", 300);
    lib("ig", "instagram", "2026-12-02T10:00:00.000Z", 80);
    const s = periodStats(db, 7, NOW);
    const tt = s.platforms.find((p) => p.platform === "tiktok")!;
    expect(tt).toMatchObject({ viewsFrom: "account", views: 700, postViews: 300 }); // 27 Nov – 3 Dec
    // Instagram has no daily figures yet: falls back to posts published in the period.
    expect(s.platforms.find((p) => p.platform === "instagram")).toMatchObject({ viewsFrom: "posts", views: 80 });
    expect(s.total).toMatchObject({ views: 780, postViews: 380 });
    expect(s.viewsUpTo).toBe("2026-12-03");
  });

  it("custom ranges count whole days, first day included and nothing before it", () => {
    for (const d of days("2026-10-01", "2026-12-03")) day(d, "tiktok", d === "2026-10-31" ? 99_999 : 10);
    lib("x", "tiktok", "2026-11-05T10:00:00.000Z", 5);
    const r = parseRange({ p: "custom", from: "2026-11-01", to: "2026-11-30" }, 30, NOW);
    expect(periodStats(db, r.days, r.now).total.views).toBe(300);
    expect(periodDays(r.days, r.now)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });

  it("needs figures from the start of the period", () => {
    for (const d of days("2026-11-20", "2026-12-03")) day(d, "tiktok", 10);
    expect(accountViews(db, "tiktok", "2026-11-21", "2026-12-04")).toEqual({ views: 130, upTo: "2026-12-03" });
    expect(accountViews(db, "tiktok", "2026-11-01", "2026-12-04")).toBeNull();
  });

  it("compares with the period before only when the figures reach back that far", () => {
    for (const d of days("2026-11-20", "2026-12-03")) day(d, "tiktok", d < "2026-11-27" ? 50 : 100);
    for (const [i, at] of ["2026-11-21", "2026-11-22", "2026-11-23"].entries()) lib(`p${i}`, "tiktok", `${at}T10:00:00.000Z`, 1);
    lib("now", "tiktok", "2026-12-01T10:00:00.000Z", 1);
    expect(periodStats(db, 7, NOW).previous?.views).toBe(350);
    db.prepare("DELETE FROM account_daily WHERE day<'2026-11-24'").run();
    expect(periodStats(db, 7, NOW).previous?.views).toBe(0); // no comparison shown
  });

  it("a platform reporting 2 days late doesn't read as a drop: same number of days on both sides", () => {
    for (const d of days("2026-11-10", "2026-12-02")) day(d, "tiktok", 100); // flat, but nothing yet for 3 Dec
    for (const [i, at] of ["2026-11-21", "2026-11-22", "2026-11-23"].entries()) lib(`p${i}`, "tiktok", `${at}T10:00:00.000Z`, 1);
    const s = periodStats(db, 7, NOW);
    expect(s.viewsUpTo).toBe("2026-12-02");
    expect(s.total.views).toBe(600); // 27 Nov – 2 Dec
    expect(s.previous?.views).toBe(600); // 21 – 26 Nov, not 20 – 26 Nov (700, a fake ▼14%)
  });
});

describe("people reached (Instagram)", () => {
  it("fetches a period's unique reach once and caches it; longer than 90 days has none", async () => {
    const p = periodDays(30, NOW);
    expect(await periodReach(db, fakeZ({ reach: 173_710 }), p.from, p.to, NOW)).toBe(173_710);
    expect(calls[0]).toMatchObject({ platform: "instagram", metrics: ["reach"], from: "2026-11-04", to: "2026-12-03", type: "total_value" });
    expect(await periodReach(db, fakeZ({ reach: 1 }), p.from, p.to, NOW)).toBe(173_710);
    expect(calls).toHaveLength(1);
    expect(cachedReach(db, p.from, p.to, NOW)).toBe(173_710);
    const y = periodDays(365, NOW);
    expect(await periodReach(db, fakeZ(), y.from, y.to, NOW)).toBeNull();
  });

  it("keeps the last known number when Zernio is down", async () => {
    const p = periodDays(7, NOW);
    await periodReach(db, fakeZ({ reach: 5000 }), p.from, p.to, NOW);
    const later = new Date(NOW.getTime() + 7 * 3600_000);
    expect(await periodReach(db, fakeZ({ fail: true }), p.from, p.to, later)).toBe(5000);
  });
});
