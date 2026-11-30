import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser, errorResponse } from "@/lib/current";
import { setCreds, CRED_KEYS, type CredKey } from "@/lib/connect";

/** Admins save app keys from Settings. Values are write-only: they are never sent back to the browser. */
export async function POST(req: Request) {
  const u = await requireUser("admin");
  if (u instanceof NextResponse) return u;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const values: Partial<Record<CredKey, string>> = {};
  for (const k of CRED_KEYS) if (typeof body[k] === "string") values[k] = body[k] as string;
  try { return NextResponse.json({ changed: setCreds(runtime().db, values, u) }); } catch (e) { return errorResponse(e); }
}
