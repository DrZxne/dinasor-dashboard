import { NextResponse } from "next/server";
import { runtime } from "@/lib/runtime";
import { requireUser } from "@/lib/current";
import { saveMedia } from "@/lib/media";

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "video/mp4", "video/quicktime"]);
const MAX_BYTES = 300 * 1024 * 1024;

/** The file's first bytes must match its type, so nothing else can be stored and later served as "media". */
function looksLike(b: Buffer, mime: string): boolean {
  const at = (off: number, hex: string) => b.subarray(off, off + hex.length / 2).toString("hex") === hex;
  if (mime === "image/png") return at(0, "89504e470d0a1a0a");
  if (mime === "image/jpeg") return at(0, "ffd8ff");
  if (mime === "image/webp") return at(0, "52494646") && at(8, "57454250");
  // MP4 / MOV: an "ftyp", "moov", "mdat", "free", "skip" or "wide" box at the start
  return ["66747970", "6d6f6f76", "6d646174", "66726565", "736b6970", "77696465"].some((h) => at(4, h));
}

/** Upload an image or video (multipart field `file`). Returns the media id used in posts. */
export async function POST(req: Request) {
  const u = await requireUser("editor");
  if (u instanceof NextResponse) return u;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "no_file", message: "The file did not arrive. Try again, or use a file under 300 MB." }, { status: 400 });
  if (!ALLOWED.has(file.type)) return NextResponse.json({ error: "bad_type", message: "Use PNG, JPG, WebP, MP4 or MOV" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "too_big", message: "Files must be under 300 MB" }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!looksLike(bytes, file.type)) return NextResponse.json({ error: "bad_type", message: "This file isn't really a PNG, JPG, WebP, MP4 or MOV" }, { status: 400 });
  const { db, cfg } = runtime();
  const m = saveMedia(db, cfg.dataDir, bytes, file.type);
  return NextResponse.json({ media: m }, { status: 201 });
}
