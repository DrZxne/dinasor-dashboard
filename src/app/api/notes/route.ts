import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { addNote } from "@/lib/publishing";

export async function POST(req: Request) {
  const b = await body<{ day?: string; text?: string }>(req);
  return route("editor", (u) => ({ note: addNote(runtime().db, String(b.day ?? ""), String(b.text ?? ""), u) }));
}
