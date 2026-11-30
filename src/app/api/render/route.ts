import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { renderTemplate } from "@/lib/render";
import { TEMPLATES, type TemplateId } from "@/templates";

/** Render a branded template to PNG (real Readex Pro, never AI-drawn text). */
export async function POST(req: Request) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const b = (await req.json().catch(() => ({}))) as { templateId?: TemplateId; fields?: Record<string, string>; photoMediaId?: string };
  if (!b.templateId || !(b.templateId in TEMPLATES)) return NextResponse.json({ error: "bad_template" }, { status: 400 });
  const { db, cfg } = runtime();
  try {
    const media = await renderTemplate(db, cfg, b.templateId, b.fields ?? {}, b.photoMediaId);
    return NextResponse.json({ media }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: "render_failed", message: (e as Error).message }, { status: 500 });
  }
}
