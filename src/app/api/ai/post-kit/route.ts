import { NextResponse } from "next/server";
import { route, body } from "@/lib/api";
import { services } from "@/lib/services";
import { factsForAi } from "@/lib/facts";
import { getSetting } from "@/lib/repo";
import { findEvergreenIssues } from "@/lib/evergreen";
import { getSets, topTags, normalizeTag } from "@/lib/hashtags";

const B64 = /^[A-Za-z0-9+/=]+$/;

/** { kind, idea?, frames: base64 JPEGs } → caption options + hashtags for a dropped video/photo. Captions with prices are dropped. */
export async function POST(req: Request) {
  const b = await body<{ kind?: string; idea?: string; frames?: unknown }>(req);
  return route("editor", async () => {
    const { db, ai } = services();
    if (!ai?.postKit) return NextResponse.json({ error: "no_ai", message: "Add the Anthropic API key in Settings to get captions" }, { status: 400 });
    const frames = (Array.isArray(b.frames) ? b.frames : []).map(String).filter((f) => f.length < 600_000 && B64.test(f)).slice(0, 4);
    if (!frames.length) return NextResponse.json({ error: "no_frames", message: "Couldn't read the video. Try again." }, { status: 400 });
    const pool = [...new Set([...getSets(db).flatMap((s) => s.tags), ...topTags(db, 20).map((t) => t.tag)])];
    const r = await ai.postKit({ kind: String(b.kind ?? "reel"), idea: String(b.idea ?? "").slice(0, 300), frames, facts: factsForAi(db, new Date().toISOString().slice(0, 10)), whatWorks: getSetting(db, "what_works") ?? "", tagPool: pool });
    return {
      seen: r.seen,
      captions: r.captions.map((c) => c.replace(/#[\p{L}\p{N}_]+/gu, "").trim()).filter((c) => c && findEvergreenIssues(c).length === 0),
      hashtags: [...new Set(r.hashtags.map(normalizeTag).filter((t) => t && findEvergreenIssues(t).length === 0))].slice(0, 8),
    };
  });
}
