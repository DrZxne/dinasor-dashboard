import { NextResponse } from "next/server";
import { requireUser, errorResponse } from "@/lib/current";
import { services } from "@/lib/services";
import { logFact, archiveFact, allFacts } from "@/lib/facts";

export async function GET() {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  return NextResponse.json({ facts: allFacts(services().db) });
}

export async function POST(req: Request) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const { line } = (await req.json().catch(() => ({}))) as { line?: string };
  const { db, ai } = services();
  try { return NextResponse.json({ fact: await logFact(db, ai, String(line ?? ""), u) }, { status: 201 }); }
  catch (e) { try { return errorResponse(e); } catch { return NextResponse.json({ error: "bad", message: (e as Error).message }, { status: 400 }); } }
}

export async function DELETE(req: Request) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  archiveFact(services().db, Number(new URL(req.url).searchParams.get("id")), u);
  return NextResponse.json({ ok: true });
}
