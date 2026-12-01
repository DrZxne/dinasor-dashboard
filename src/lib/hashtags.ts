// Hashtag sets and quick-pick helpers. Pure functions are shared by the composer (browser) and server.
import type { Db } from "./db";

export type HashtagSet = { name: string; tags: string[]; auto: boolean };
export type TopTag = { tag: string; posts: number; avgViews: number };

const TAG_RE = /#[\p{L}\p{N}_]+/gu;

/** "قهوة مختصة" / "#قهوة_مختصة" / "قهوة_مختصة" → "#قهوة_مختصة". Empty when nothing usable is left. */
export function normalizeTag(raw: string): string {
  const s = raw.trim().replace(/^#+/, "").replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "");
  return s ? `#${s}` : "";
}
export function parseTags(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/[\s,،]+/)) { const t = normalizeTag(part); if (t && !out.includes(t)) out.push(t); }
  return out;
}
/** Hashtags already in a caption (case-insensitive for Latin tags). */
export function tagsIn(caption: string): string[] { return [...new Set((caption.match(TAG_RE) ?? []).map((t) => t.toLowerCase()))]; }
export const hasTag = (caption: string, tag: string) => tagsIn(caption).includes(tag.toLowerCase());

/** Adds tags to the hashtag line at the end of the caption (one line, after a blank line), skipping ones already there. */
export function addTags(caption: string, tags: string[]): string {
  const have = new Set(tagsIn(caption));
  const add = tags.map(normalizeTag).filter((t) => t && !have.has(t.toLowerCase()) && (have.add(t.toLowerCase()), true));
  if (!add.length) return caption;
  const lines = caption.replace(/\s+$/, "").split("\n");
  const last = lines[lines.length - 1] ?? "";
  if (last.trim() && last.trim().split(/\s+/).every((w) => /^#[\p{L}\p{N}_]+$/u.test(w))) {
    lines[lines.length - 1] = `${last.trim()} ${add.join(" ")}`;
    return lines.join("\n");
  }
  const body = lines.join("\n").trim();
  return body ? `${body}\n\n${add.join(" ")}` : add.join(" ");
}
/** Removes tags wherever they appear and tidies the spaces and empty lines left behind. */
export function removeTags(caption: string, tags: string[]): string {
  const drop = new Set(tags.map((t) => normalizeTag(t).toLowerCase()));
  return caption
    .replace(TAG_RE, (m) => (drop.has(m.toLowerCase()) ? "" : m))
    .split("\n").map((l) => l.replace(/[ \t]{2,}/g, " ").trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n").trim();
}
/** Set chip: pressed when every tag is in; clicking adds the missing ones, or removes all when it's fully in. */
export function toggleSet(caption: string, tags: string[]): string {
  return tags.every((t) => hasTag(caption, t)) ? removeTags(caption, tags) : addTags(caption, tags);
}

// ---- Server side ----

export const DEFAULT_SETS: HashtagSet[] = [
  { name: "ديناصور", tags: ["#ديناصور", "#تطبيق_ديناصور"], auto: true },
  { name: "قهوة", tags: ["#قهوة", "#اشتراك_قهوة", "#عشاق_القهوة"], auto: false },
  { name: "الشرقية", tags: ["#مقاهي_الشرقية", "#كافيهات_الخبر", "#كافيهات_الدمام"], auto: false },
  { name: "انتشار", tags: ["#اكسبلور", "#fyp"], auto: false },
];

export function cleanSets(input: unknown): HashtagSet[] {
  if (!Array.isArray(input)) throw new Error("Hashtag sets must be a list");
  const out: HashtagSet[] = [];
  for (const raw of input.slice(0, 30)) {
    const r = raw as Partial<HashtagSet>;
    const name = String(r?.name ?? "").trim().slice(0, 40);
    const tags = (Array.isArray(r?.tags) ? r.tags.map(String) : parseTags(String(r?.tags ?? ""))).map(normalizeTag).filter(Boolean);
    const uniq = [...new Set(tags)].slice(0, 30);
    if (name && uniq.length) out.push({ name, tags: uniq, auto: !!r?.auto });
  }
  return out;
}
export function getSets(db: Db): HashtagSet[] {
  const v = (db.prepare("SELECT value FROM settings WHERE key='hashtag_sets'").get() as { value: string } | undefined)?.value;
  if (!v) return DEFAULT_SETS;
  try { return cleanSets(JSON.parse(v)); } catch { return DEFAULT_SETS; }
}
export function saveSets(db: Db, sets: unknown): HashtagSet[] {
  const clean = cleanSets(sets);
  db.prepare("INSERT INTO settings(key,value) VALUES('hashtag_sets',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(clean));
  return clean;
}
/** Hashtags from published posts, most used first (2+ posts), with their average views. */
export function topTags(db: Db, limit = 14): TopTag[] {
  const rows = db.prepare("SELECT caption, views FROM library WHERE caption LIKE '%#%'").all() as { caption: string; views: number | null }[];
  const m = new Map<string, { n: number; v: number; show: string }>();
  for (const r of rows) for (const t of new Set(r.caption.match(TAG_RE) ?? [])) {
    const k = t.toLowerCase(); const e = m.get(k) ?? { n: 0, v: 0, show: t };
    e.n++; e.v += r.views ?? 0; m.set(k, e);
  }
  return [...m.values()].filter((e) => e.n >= 2).sort((a, b) => b.n - a.n || b.v - a.v).slice(0, limit)
    .map((e) => ({ tag: e.show, posts: e.n, avgViews: Math.round(e.v / e.n) }));
}
