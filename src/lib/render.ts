import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "playwright";
import type { Db } from "./db";
import type { Config } from "./config";
import { saveMedia, getMedia, type Media } from "./media";
import { TEMPLATES, BASE_CSS, LOCK, type TemplateId } from "../templates";

const BEANS = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E%3Cellipse cx='30' cy='34' rx='26' ry='36' transform='rotate(-30 30 34)' fill='%23${"COLOR"}'/%3E%3Cellipse cx='120' cy='118' rx='22' ry='30' transform='rotate(35 120 118)' fill='%23${"COLOR"}'/%3E%3C/svg%3E")`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const fmt = (s: string) => esc(s).replace(/\*([^*]+)\*/g, '<span class="em">$1</span>');

const publicDir = () => path.resolve(process.cwd(), "public");

export function buildTemplateHtml(id: TemplateId, fields: Record<string, string>, photoUrl?: string): string {
  const t = TEMPLATES[id];
  const f: Record<string, string> = {};
  for (const k of t.fields) f[k] = fmt(fields[k] ?? "");
  const asset = pathToFileURL(publicDir()).href;
  const font = fs.readFileSync(path.join(publicDir(), "fonts/readex-pro.css"), "utf8").replaceAll("url('/fonts/", `url('${asset}/fonts/`);
  const cls = [t.ground, t.w > t.h ? "wide" : ""].join(" ");
  const beans = BEANS.replaceAll("COLOR", t.ground === "sun" ? "F5B814" : "5A362A");
  const vars = `--w:${t.w}px;--h:${t.h}px;--beans:${beans};${photoUrl ? `--photo:url('${photoUrl}');` : ""}`;
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>${font}${BASE_CSS}body{${vars}}</style></head>
<body class="${cls}"><div class="in">${t.body(f)}</div>${LOCK(t.ground).replaceAll("{{asset}}", asset)}</body></html>`;
}

let browser: Promise<Browser> | null = null;
const getBrowser = () => (browser ??= chromium.launch());

export async function renderTemplate(db: Db, cfg: Pick<Config, "dataDir">, id: TemplateId, fields: Record<string, string>, photoMediaId?: string): Promise<Media> {
  const t = TEMPLATES[id];
  let photoUrl: string | undefined;
  if (photoMediaId) {
    const m = getMedia(db, photoMediaId);
    if (!m) throw new Error(`photo ${photoMediaId} not found`);
    photoUrl = pathToFileURL(path.resolve(cfg.dataDir, m.path)).href;
  }
  const tmpDir = path.resolve(cfg.dataDir, "tmp"); fs.mkdirSync(tmpDir, { recursive: true });
  const file = path.join(tmpDir, `render-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(file, buildTemplateHtml(id, fields, photoUrl));
  const page = await (await getBrowser()).newPage({ viewport: { width: t.w, height: t.h }, deviceScaleFactor: 1 });
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ type: "png" });
    return saveMedia(db, cfg.dataDir, png, "image/png", { width: t.w, height: t.h });
  } finally { await page.close(); fs.rmSync(file, { force: true }); }
}
