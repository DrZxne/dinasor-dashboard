import { NextResponse } from "next/server";
import { requireUser } from "@/lib/current";
import { runtime } from "@/lib/runtime";
import { listInbox, type InboxFilter } from "@/lib/inbox";

export async function GET(req: Request) {
  const u = await requireUser("viewer");
  if (u instanceof NextResponse) return u;
  const f = (new URL(req.url).searchParams.get("filter") ?? "needs") as InboxFilter;
  return NextResponse.json({ items: listInbox(runtime().db, ["needs", "auto", "all"].includes(f) ? f : "needs") });
}
