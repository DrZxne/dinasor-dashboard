import { NextResponse } from "next/server";
import { route } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { postTable, bestTimes, inboxReport, tagReport, publishTrend, followerTrend, toCsv, type Trend } from "@/lib/reports";
import { parseRange } from "@/lib/range";

/** Spreadsheet export of any report: ?r=posts|profiles|audience|times|inbox|tags&p=7|30|90|365 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const r = q.get("r") ?? "posts";
  const range = parseRange({ p: q.get("p") ?? undefined, from: q.get("from") ?? undefined, to: q.get("to") ?? undefined }, 30);
  const p = range.days, end = range.now;
  return route("viewer", () => {
    const { db } = runtime();
    let rows: Record<string, unknown>[] = [];
    const trendRows = (t: Trend) => t.days.map((d, i) => ({ day: d, ...Object.fromEntries(t.series.map((s) => [s.key, Number.isNaN(s.values[i]) ? "" : s.values[i]])) }));
    if (r === "posts") rows = postTable(db, p, "date", undefined, end).map((x) => ({ published: x.publishedAt, platform: x.platform, caption: x.caption, views: x.views, likes: x.likes, comments: x.comments, shares: x.shares, saves: x.saves, engagements: x.engagements, engagement_rate: x.rate.toFixed(4), campaign: x.campaign ?? "", link: x.permalink ?? "" }));
    else if (r === "profiles") rows = trendRows(publishTrend(db, p, "views", end));
    else if (r === "audience") rows = trendRows(followerTrend(db, p, end));
    else if (r === "times") rows = bestTimes(db).cells.map((c) => ({ weekday: c.dow, from_hour: c.block * 3, posts: c.posts, avg_views: c.views, engagement_rate: c.rate.toFixed(4) }));
    else if (r === "inbox") rows = inboxReport(db, p, end).people.map((x) => ({ person: x.name, replies: x.replies, completed: x.completed, median_minutes: x.medianMinutes ?? "" }));
    else if (r === "tags") { const g = tagReport(db, p, end); rows = (["format", "topic", "campaign"] as const).flatMap((k) => g[k].map((x) => ({ group: k, name: x.name, posts: x.posts, avg_views: x.avgViews, engagement_rate: x.rate.toFixed(4) }))); }
    return new NextResponse(toCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="dinasor-${r}-${range.custom ? `${range.from}_${range.to}` : `${p}d`}.csv"` } });
  });
}
