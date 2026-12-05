import { route, body } from "@/lib/api";
import { runtime } from "@/lib/runtime";
import { getAbout, saveAbout } from "@/lib/about";

export async function GET() {
  return route("viewer", () => getAbout(runtime().db));
}
/** { text }: the whole "About Dinasor" text. */
export async function PUT(req: Request) {
  const b = await body<{ text?: string }>(req);
  return route("editor", (u) => ({ text: saveAbout(runtime().db, String(b.text ?? ""), u) }));
}
