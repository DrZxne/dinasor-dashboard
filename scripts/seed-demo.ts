// Fills a SEPARATE data folder with synthetic demo posts for design review and training.
// Never point DATA_DIR at the real ./data. Usage: DATA_DIR=<empty folder> npx tsx scripts/seed-demo.ts
import fs from "node:fs";
import path from "node:path";
import { openDb } from "../src/lib/db";
import { createAdmin, createUser, acceptInvite } from "../src/lib/users";
import { createPost, setPostStatus, saveAccount, approvePost } from "../src/lib/repo";
import { saveMedia } from "../src/lib/media";
import { renderTemplate } from "../src/lib/render";

const dir = process.env.DATA_DIR;
if (!dir || path.resolve(dir) === path.resolve("data")) { console.error("Set DATA_DIR to an empty demo folder (not ./data)"); process.exit(1); }
const db = openDb(path.join(dir, "dinasor.db"));
const owner = createAdmin(db, "Demo", "123456");
const sara = acceptInvite(db, createUser(db, { name: "سارة", role: "editor" }, owner).inviteCode, "135790");
createUser(db, { name: "Omar", role: "viewer" }, owner);
saveAccount(db, { platform: "instagram", handle: "dinasorapp", token: {}, status: "connected" });
saveAccount(db, { platform: "x", handle: "dinasorapp", token: {}, status: "reconnect_needed" });
saveAccount(db, { platform: "tiktok", handle: "dinasorapp", token: { accountId: "demo" }, status: "connected" });

const at = (h: number, m = 0, dayOffset = 0) => { const d = new Date(); const r = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(d)}T00:00:00+03:00`); r.setUTCDate(r.getUTCDate() + dayOffset); r.setUTCMinutes(r.getUTCMinutes() + h * 60 + m); return r.toISOString(); };
const media = async (id: Parameters<typeof renderTemplate>[2], f: Record<string, string>) => (await renderTemplate(db, { dataDir: dir }, id, f)).id;

const fact = await media("story-fact", { label: "معلومة قهوة", headline: "الإسبريسو أساس كل مشروب", body: "اللاتيه والكابتشينو والفلات وايت كلها تبدأ من شوت إسبريسو واحد.", cta: "كوبك اليومي في تطبيق ديناصور ☕" });
const quiz = await media("story-quiz", { label: "اختبر نفسك", question: "أي مشروب فيه حليب أكثر؟", a: "كورتادو", b: "لاتيه", c: "ماكياتو", cta: "جاوب في الستوري 🦖" });
const feed = await media("feed-post", { label: "ديناصور", headline: "كوب كل يوم، من أي مقهى شريك", body: "اشتراك واحد يفتح لك قائمة مقاهي الرياض.", cta: "حمّل تطبيق ديناصور" });

const p1 = createPost(db, { kind: "story", caption: "", scheduledAt: at(9), platforms: ["instagram", "snapchat"], mediaIds: [fact] }, sara);
setPostStatus(db, p1.id, "published"); db.prepare("UPDATE post_targets SET status='published' WHERE post_id=? AND platform='instagram'").run(p1.id);
db.prepare("UPDATE post_targets SET status='manual', error='Post this from your phone' WHERE post_id=? AND platform='snapchat'").run(p1.id);
createPost(db, { kind: "post", caption: "قهوتك اليومية صارت أسهل ☕ اختر مقهاك المفضل من التطبيق.", scheduledAt: at(13), platforms: ["instagram", "x"], mediaIds: [feed] }, sara);
const p3 = createPost(db, { kind: "story", caption: "", scheduledAt: at(20), platforms: ["instagram", "snapchat"], mediaIds: [quiz] }, owner);
approvePost(db, p3.id, p3.version, owner);
const p4 = createPost(db, { kind: "post", caption: "اشترك الآن بـ 99 ريال فقط", scheduledAt: at(17, 30), platforms: ["instagram"], mediaIds: [feed] }, sara);
const p5 = createPost(db, { kind: "post", caption: "صباح القهوة 🌿", scheduledAt: at(8, 0, -1), platforms: ["instagram", "x"], mediaIds: [feed] }, sara);
setPostStatus(db, p5.id, "missed");
for (let d = 1; d <= 5; d++) {
  const p = createPost(db, { kind: d % 2 ? "story" : "post", caption: d % 2 ? "" : "مقهى شريك جديد في الرياض 🦖", scheduledAt: at(10 + d, 0, d), platforms: d % 2 ? ["instagram", "snapchat"] : ["instagram", "x"], mediaIds: [d % 2 ? fact : feed] }, sara);
  if (d > 2) approvePost(db, p.id, p.version, owner);
}
void p4; void saveMedia; void fs;
console.log("Demo data ready. Sign in as Demo / 123456");
process.exit(0);
