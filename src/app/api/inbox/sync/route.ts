import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";
import { services } from "@/lib/services";
import { syncInbox } from "@/lib/inbox";

/** Refresh button: pull new comments and DMs now instead of waiting for the 2-minute sync. */
export async function POST() {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { db, z, ai } = services();
  if (!z) return NextResponse.json({ error: "no_zernio", message: "Connect Zernio in Settings first" }, { status: 400 });
  try { return NextResponse.json(await syncInbox(db, z, ai)); }
  catch (e) { return NextResponse.json({ error: "sync_failed", message: (e as Error).message }, { status: 500 }); }
}
