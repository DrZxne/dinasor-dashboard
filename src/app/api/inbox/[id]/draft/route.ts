import { NextResponse } from "next/server";
import { route, body } from "@/lib/api";
import { services } from "@/lib/services";
import { draftOnRequest } from "@/lib/comment-actions";

type Ctx = { params: Promise<{ id: string }> };

/** The AI button: { focus?: the message to answer, note?: context from the person } → a reply draft. Nothing is sent. */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const b = await body<{ focus?: string; note?: string }>(req);
  return route("editor", async (u) => {
    const { db, z, ai } = services();
    if (!ai) return NextResponse.json({ error: "no_ai", message: "Add the Anthropic key in Settings to use the AI button" }, { status: 400 });
    return draftOnRequest(db, z, ai, id, { focus: b.focus, note: b.note }, u);
  });
}
