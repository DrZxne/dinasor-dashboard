// Dev helper: renders one sample of each template into data/preview/
import fs from "node:fs";
import { openDb } from "../src/lib/db";
import { renderTemplate } from "../src/lib/render";
import { readMedia } from "../src/lib/media";
const db = openDb(":memory:"); const cfg = { dataDir: "./data" };
const samples: [string, Record<string, string>][] = [
  ["story-fact", { label: "معلومة قهوة", headline: "في كوب القهوة *أكثر من ٨٠٠* مركب عطري", body: "عشان كذا الريحة نص المتعة.", cta: "كنت تدري؟ رد علينا" }],
  ["story-quiz", { label: "اختبر نفسك", question: "حبة البن قبل التحميص *وش لونها؟*", a: "بني", b: "أخضر", c: "أسود", cta: "جاوب بالرد" }],
  ["feed-post", { label: "اشتراك ديناصور", headline: "كوب قهوتك *كل يوم علينا*", body: "كود يومي لكوب من أي مقهى معنا", cta: "حمّل التطبيق" }],
];
fs.mkdirSync("data/preview", { recursive: true });
for (const [id, f] of samples) { const m = await renderTemplate(db, cfg, id as never, f); fs.writeFileSync(`data/preview/${id}.png`, readMedia(db, m.id, "./data")!.bytes); }
process.exit(0);
