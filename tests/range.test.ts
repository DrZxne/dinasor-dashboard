import { describe, it, expect } from "vitest";
import { parseRange, rangeQs } from "@/lib/range";
import { openDb } from "@/lib/db";
import { periodStats } from "@/lib/insights";

const NOW = new Date("2026-12-01T09:00:00.000Z"); // 12:00 in Riyadh

describe("report ranges", () => {
  it("presets and fallback", () => {
    expect(parseRange({ p: "90" }, 30, NOW)).toMatchObject({ days: 90, custom: false, to: "2026-12-01" });
    expect(parseRange({ p: "12" }, 30, NOW).days).toBe(30);
    expect(rangeQs(parseRange({ p: "7" }, 30, NOW))).toBe("p=7");
  });
  it("custom ranges: whole Riyadh days, swapped if backwards, capped at today", () => {
    const r = parseRange({ p: "custom", from: "2026-11-30", to: "2026-11-01" }, 30, NOW);
    expect(r).toMatchObject({ custom: true, from: "2026-11-01", to: "2026-11-30", days: 30 });
    expect(r.now.toISOString()).toBe("2026-11-30T20:59:59.999Z");
    expect(rangeQs(r)).toBe("p=custom&from=2026-11-01&to=2026-11-30");
    const future = parseRange({ p: "custom", from: "2026-11-25", to: "2027-01-10" }, 30, NOW);
    expect(future.to).toBe("2026-12-01");
    expect(future.now.getTime()).toBe(NOW.getTime());
    expect(parseRange({ p: "custom", from: "nope", to: "2026-11-01" }, 30, NOW)).toMatchObject({ custom: false, days: 30 });
  });
  it("period stats count posts inside the range, all-time counts everything", () => {
    const db = openDb(":memory:");
    const ins = db.prepare("INSERT INTO library(remote_id,platform,published_at,views,likes,comments,shares) VALUES(?,?,?,?,0,0,0)");
    ins.run("a", "instagram", "2026-06-01T10:00:00.000Z", 1000); ins.run("b", "instagram", "2026-11-10T10:00:00.000Z", 50); ins.run("c", "tiktok", "2026-11-20T10:00:00.000Z", 70);
    const r = parseRange({ p: "custom", from: "2026-11-01", to: "2026-11-15" }, 30, NOW);
    const s = periodStats(db, r.days, r.now);
    expect(s.total.views).toBe(50);
    expect(s.allTime.total).toMatchObject({ views: 1120, posts: 3, since: "2026-06-01T10:00:00.000Z" });
    expect(s.allTime.instagram.views).toBe(1050);
  });
});
