import { NextResponse } from "next/server";
import { route, body } from "@/lib/api";
import { services } from "@/lib/services";
import { factsForAi } from "@/lib/facts";
import { getSetting } from "@/lib/repo";
import { findEvergreenIssues } from "@/lib/evergreen";

/** { kind, idea } → 3 caption ideas (needs the Anthropic key). Ideas with prices are dropped. */
export async function POST(req: Request) {
  const b = await body<{ kind?: string; idea?: string }>(req);
  return route("editor", async () => {
    const { db, ai } = services();
    if (!ai?.captionIdeas) return NextResponse.json({ error: "no_ai", message: "Add the Anthropic API key in Settings to get caption ideas" }, { status: 400 });
    const r = await ai.captionIdeas({ kind: String(b.kind ?? "post"), idea: String(b.idea ?? "").slice(0, 300), facts: factsForAi(db, new Date().toISOString().slice(0, 10)), whatWorks: getSetting(db, "what_works") ?? "" });
    return { captions: r.captions.filter((c) => findEvergreenIssues(c).length === 0) };
  });
}
