import { NextResponse } from "next/server";
import { route, body } from "@/lib/api";
import { services } from "@/lib/services";
import { runtime } from "@/lib/runtime";
import { sendReply } from "@/lib/inbox";
import { assign, setTags, complete, reopen, replying, stopReplying, contactHistory } from "@/lib/engage";
import { commentAction, COMMENT_ACTIONS, type CommentAction } from "@/lib/comment-actions";

type Ctx = { params: Promise<{ id: string }> };

/** Contact history for the side panel. */
export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  return route("viewer", () => ({ history: contactHistory(runtime().db, id) }));
}

/** Actions: send {text}, complete (alias dismiss), reopen, assign {userId|null}, tags {tags}, replying, stop_replying,
 *  and on comments: like, unlike, hide, unhide, delete, pin, unpin, private_reply {text}. */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const b = await body<{ action?: string; text?: string; userId?: string | null; tags?: string[] }>(req);
  return route("editor", async (u) => {
    const { db, z } = services();
    switch (b.action) {
      case "dismiss": case "complete": complete(db, [id], u); return { ok: true };
      case "reopen": reopen(db, id, u); return { ok: true };
      case "assign": assign(db, [id], b.userId || null, u); return { ok: true };
      case "tags": return { tags: setTags(db, id, Array.isArray(b.tags) ? b.tags.map(String) : [], u) };
      case "replying": return { other: replying(db, id, u) };
      case "stop_replying": stopReplying(db, id, u); return { ok: true };
      case "send":
        if (!z) return NextResponse.json({ error: "no_zernio", message: "Connect Zernio in Settings first" }, { status: 400 });
        try { return { item: await sendReply(db, z, id, String(b.text ?? ""), u) }; } finally { stopReplying(db, id, u); }
      default:
        if (COMMENT_ACTIONS.includes(b.action as CommentAction)) {
          if (!z) return NextResponse.json({ error: "no_zernio", message: "Connect Zernio in Settings first" }, { status: 400 });
          return { item: await commentAction(db, z, id, b.action as CommentAction, u, String(b.text ?? "")) };
        }
        return NextResponse.json({ error: "bad_action" }, { status: 400 });
    }
  });
}
