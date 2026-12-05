// "About Dinasor": the facts that rarely change (what it is, which cities, rules). One text the whole team can edit.
// Starts from content/about-dinasor.md; after the first save the dashboard copy is the live one. The AI reads it on every call.
import fs from "node:fs";
import type { Db } from "./db";
import { getSetting, setSetting } from "./repo";
import { requireRole, type User } from "./users";
import { logActivity } from "./activity";

export const ABOUT_FILE = "content/about-dinasor.md";
const MAX = 8000;

export function getAbout(db: Db, file = ABOUT_FILE): { text: string; saved: boolean } {
  const v = getSetting(db, "about_dinasor");
  if (v) return { text: v, saved: true };
  let text = "";
  try { text = fs.readFileSync(file, "utf8").replace(/^# .*\n+(The live copy[^\n]*\n[^\n]*\n+)?/, "").trim(); } catch { /* no file */ }
  const old = getSetting(db, "info_sheet"); // the earlier "Info sheet" from Settings, folded in
  return { text: [text, old].filter(Boolean).join("\n\n"), saved: false };
}

export function saveAbout(db: Db, text: string, by: User): string {
  requireRole(by, "editor");
  const clean = String(text ?? "").replace(/\r\n/g, "\n").trim().slice(0, MAX);
  if (!clean) throw new Error("Write at least one line");
  setSetting(db, "about_dinasor", clean);
  setSetting(db, "info_sheet", null);
  logActivity(db, by.id, "about.update", null, { chars: clean.length });
  return clean;
}
