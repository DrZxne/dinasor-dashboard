import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";
import { runtime } from "@/lib/runtime";
import { backupNow } from "@/lib/backup";

export async function POST() {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const { db, cfg } = runtime();
  try { return NextResponse.json(backupNow(db, cfg.dataDir)); }
  catch (e) { return NextResponse.json({ error: "backup_failed", message: (e as Error).message }, { status: 500 }); }
}
