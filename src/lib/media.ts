import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Db } from "./db";
import type { Config } from "./config";

export type Media = { id: string; path: string; mime: string; width: number | null; height: number | null };
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "video/mp4": "mp4", "video/quicktime": "mov" };

export function saveMedia(db: Db, dataDir: string, bytes: Buffer, mime: string, dims?: { width: number; height: number }): Media {
  const id = crypto.randomBytes(18).toString("base64url"); // 24 chars
  const rel = path.join("media", `${id}.${EXT[mime] ?? "bin"}`);
  fs.mkdirSync(path.join(dataDir, "media"), { recursive: true });
  fs.writeFileSync(path.join(dataDir, rel), bytes);
  setMediaRoot(db, dataDir);
  db.prepare("INSERT INTO media(id,path,mime,width,height,created_at) VALUES(?,?,?,?,?,?)").run(id, rel, mime, dims?.width ?? null, dims?.height ?? null, new Date().toISOString());
  return { id, path: rel, mime, width: dims?.width ?? null, height: dims?.height ?? null };
}

export function getMedia(db: Db, id: string): Media | null {
  return (db.prepare("SELECT id,path,mime,width,height FROM media WHERE id=?").get(id) as Media | undefined) ?? null;
}

/** dataDir is resolved from the stored relative path; returns null for unknown ids or missing files. */
export function readMedia(db: Db, id: string, dataDir?: string): { bytes: Buffer; mime: string } | null {
  const m = getMedia(db, id);
  if (!m) return null;
  const dir = dataDir ?? mediaRoot(db);
  try { return { bytes: fs.readFileSync(path.join(dir, m.path)), mime: m.mime }; } catch { return null; }
}

/** Where a media file is on disk and how big it is, so it can be sent in parts (video previews need only the start). */
export function mediaFile(db: Db, id: string, dataDir?: string): { file: string; mime: string; size: number } | null {
  const m = getMedia(db, id);
  if (!m) return null;
  const file = path.join(dataDir ?? mediaRoot(db), m.path);
  try { return { file, mime: m.mime, size: fs.statSync(file).size }; } catch { return null; }
}

const roots = new WeakMap<Db, string>();
export function setMediaRoot(db: Db, dataDir: string) { roots.set(db, dataDir); }
function mediaRoot(db: Db) { return roots.get(db) ?? "./data"; }

export function mediaUrl(cfg: Pick<Config, "publicBaseUrl">, id: string): string { return `${cfg.publicBaseUrl}/media/${id}`; }
