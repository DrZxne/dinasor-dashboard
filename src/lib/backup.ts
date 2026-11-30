// Nightly backup: a consistent copy of the database plus new media files. Keeps the last 14 database copies.
import fs from "node:fs";
import path from "node:path";
import type { Db } from "./db";
import { getSetting } from "./repo";

export const KEEP = 14;

/** Google Drive for desktop if present, else data/backups. Admins can set another folder in Settings. */
export function backupDir(db: Db, dataDir: string): string {
  const set = getSetting(db, "backup_dir");
  if (set) return set;
  for (const d of ["G:\\My Drive", "G:\\محرك Drive الخاص بي"]) if (fs.existsSync(d)) return path.join(d, "Dinasor dashboard backups");
  return path.join(dataDir, "backups");
}

export function backupNow(db: Db, dataDir: string, now = new Date()): { file: string; media: number } {
  const dir = backupDir(db, dataDir);
  fs.mkdirSync(path.join(dir, "media"), { recursive: true });
  const file = path.join(dir, `dinasor-${now.toISOString().slice(0, 10)}.db`);
  if (fs.existsSync(file)) fs.rmSync(file);
  db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  let media = 0;
  const src = path.join(dataDir, "media");
  if (fs.existsSync(src)) for (const f of fs.readdirSync(src)) {
    const to = path.join(dir, "media", f);
    if (!fs.existsSync(to)) { fs.copyFileSync(path.join(src, f), to); media++; }
  }
  const dbs = fs.readdirSync(dir).filter((f) => /^dinasor-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
  for (const old of dbs.slice(0, Math.max(0, dbs.length - KEEP))) fs.rmSync(path.join(dir, old));
  return { file, media };
}
