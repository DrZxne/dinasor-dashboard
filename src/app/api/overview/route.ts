import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";
import { services } from "@/lib/services";
import { snapshotMetrics, weeklyReport } from "@/lib/insights";

/** { action: "refresh" } pulls numbers now; { action: "report" } writes the weekly report now (and sends it to Slack). */
export async function POST(req: Request) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  const { db, z, ai } = services();
  try {
    if (action === "report") return NextResponse.json({ report: await weeklyReport(db, ai, new Date().toISOString().slice(0, 10)) });
    if (!z) return NextResponse.json({ error: "no_zernio", message: "Connect Zernio in Settings first" }, { status: 400 });
    return NextResponse.json({ rows: await snapshotMetrics(db, z) });
  } catch (e) { return NextResponse.json({ error: "failed", message: (e as Error).message }, { status: 500 }); }
}
