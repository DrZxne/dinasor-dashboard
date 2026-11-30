import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { listActivity } from "@/lib/activity";

export async function GET(req: Request) {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  const q = new URL(req.url).searchParams;
  const n = (k: string) => (q.get(k) ? Number(q.get(k)) : undefined);
  return NextResponse.json({ activity: listActivity(runtime().db, { limit: n("limit"), beforeId: n("before"), userId: q.get("user") ?? undefined, subjectId: q.get("subject") ?? undefined }) });
}
