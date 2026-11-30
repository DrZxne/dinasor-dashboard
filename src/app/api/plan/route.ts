import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";
import { services } from "@/lib/services";
import { generatePlan, nextWeekStart } from "@/lib/plan";
import { lines } from "@/lib/page";

/** Draft next week now (the scheduler also does this every Sunday at 20:00). */
export async function POST() {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { db, cfg, ai } = services();
  if (!ai) return NextResponse.json({ error: "no_ai", message: "Add the Anthropic API key in Settings first" }, { status: 400 });
  const usable = lines().filter((l) => l.state === "on" || l.state === "hand").map((l) => l.platform);
  try { return NextResponse.json({ plan: await generatePlan(db, cfg, ai, nextWeekStart(), u.id, usable) }); }
  catch (e) { return NextResponse.json({ error: "plan_failed", message: (e as Error).message }, { status: 500 }); }
}
