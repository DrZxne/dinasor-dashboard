import fs from "node:fs";
import { Readable } from "node:stream";
import { runtime } from "@/lib/runtime";
import { mediaFile } from "@/lib/media";

// Sends a media file. Supports byte ranges, so a video preview (calendar, library) loads only the part it needs.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { db, cfg } = runtime();
  const clean = id.replace(/\.[a-z0-9]+$/, "");
  const m = /^[A-Za-z0-9_-]{24}$/.test(clean) ? mediaFile(db, clean, cfg.dataDir) : null;
  if (!m) return new Response("not found", { status: 404 });
  const base = { "content-type": m.mime, "cache-control": "public, max-age=31536000, immutable", "accept-ranges": "bytes" };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!range || (!range[1] && !range[2])) {
    return new Response(Readable.toWeb(fs.createReadStream(m.file)) as ReadableStream, { headers: { ...base, "content-length": String(m.size) } });
  }
  // "bytes=a-b", "bytes=a-" or "bytes=-n" (the last n bytes)
  let start = range[1] ? Number(range[1]) : Math.max(0, m.size - Number(range[2]));
  let end = range[1] && range[2] ? Number(range[2]) : m.size - 1;
  end = Math.min(end, m.size - 1);
  if (start > end || start >= m.size) return new Response(null, { status: 416, headers: { ...base, "content-range": `bytes */${m.size}` } });
  start = Math.max(0, start);
  return new Response(Readable.toWeb(fs.createReadStream(m.file, { start, end })) as ReadableStream, {
    status: 206, headers: { ...base, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${m.size}` },
  });
}
