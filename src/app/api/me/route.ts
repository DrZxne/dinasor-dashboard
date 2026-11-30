import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";

export async function GET() {
  const u = await requireUser();
  return u instanceof NextResponse ? u : NextResponse.json({ user: u });
}
