import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { saveMedia } from "@/lib/media";

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "video/mp4", "video/quicktime"]);
const MAX_BYTES = 300 * 1024 * 1024;

/** Upload an image or video (multipart field `file`). Returns the media id used in posts. */
export async function POST(req: Request) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "no_file", message: "The file did not arrive. Try again, or use a file under 300 MB." }, { status: 400 });
  if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "bad_type", message: "Use PNG, JPG, WebP, MP4 or MOV" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "too_big", message: "Files must be under 300 MB" }, { status: 400 });
  const { db, cfg } = runtime();
  const m = saveMedia(db, cfg.dataDir, Buffer.from(await file.arrayBuffer()), file.type);
  return NextResponse.json({ media: m }, { status: 201 });
}
