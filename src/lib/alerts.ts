// Phone alerts only when a person is needed: complaints, money, partners, press, the QR not working,
// chats the bot handed over, failed posts and Snapchat posts to put up by hand. Praise and "😍" stay quiet.
import type { Db } from "./db";
import { getSetting, setSetting } from "./repo";
import { notifyAll } from "./notify";

/** Words that mean a person should answer (Saudi dialect + English). No AI needed, so it costs nothing. */
const NEEDS_PERSON = new RegExp([
  // money and refunds
  "استرجاع", "استرداد", "ترجيع", "رجعوا ?(لي)? ?فلوس", "فلوسي", "انخصم", "خصم(وا)? من", "سحب(وا)? من حساب", "انسحب", "مبلغ", "فاتورة", "الغاء الاشتراك", "إلغاء الاشتراك", "الغي الاشتراك",
  "refund", "charged", "money back", "cancel (my )?subscription",
  // complaints and things not working
  "شكوى", "اشتكي", "مشكلة", "مشكله", "ما ?يشتغل", "ما ?اشتغل", "ما ?زبط", "خربان", "معطل", "سيء", "سيئ", "زفت", "نصب", "نصابين", "احتيال", "حراميه", "حرامية", "كذابين", "تعبت", "ما ?احد ?يرد", "محد ?يرد",
  "الباركود", "الكود ما", "ال ?qr", "رفض(وا)? (يعطوني|القهوة)", "ما ?عطوني",
  "scam", "not working", "doesn'?t work", "broken", "complain", "worst", "terrible",
  // partners and press
  "شراكة", "شراكه", "نتعاون", "تعاون", "مقهاي", "كوفي ?(حقي|حقنا)", "انضمام", "صحفي", "صحيفة", "مقابلة", "اعلام", "إعلام",
  "partnership", "collab", "press", "interview", "journalist",
].join("|"), "i");

export const needsPerson = (text: string | null | undefined) => !!text && NEEDS_PERSON.test(text);

/** Open inbox items that arrived since the last check and need a person. Counts each DM chat once. */
export function newNeedingPerson(db: Db): number {
  const last = Number(getSetting(db, "alert_inbox_rowid") ?? -1);
  const rows = db.prepare("SELECT rowid AS r, kind, conversation_id AS conv, status, text FROM inbox WHERE rowid > ? AND status IN ('new','drafted','needs_owner','failed')")
    .all(last < 0 ? Number.MAX_SAFE_INTEGER : last) as { r: number; kind: string; conv: string | null; status: string; text: string }[];
  const max = (db.prepare("SELECT MAX(rowid) m FROM inbox").get() as { m: number | null }).m ?? 0;
  setSetting(db, "alert_inbox_rowid", String(max)); // first run: start from now, no flood of old items
  const keys = new Set(rows.filter((x) => x.status === "needs_owner" || needsPerson(x.text)).map((x) => (x.kind === "dm" && x.conv ? `c:${x.conv}` : `i:${x.r}`)));
  return keys.size;
}

export async function alertInbox(db: Db): Promise<number> {
  const n = newNeedingPerson(db);
  if (n) await notifyAll(db, { title: "ديناصور · يحتاجك", body: n === 1 ? "رسالة تحتاج أحد من الفريق (شكوى، فلوس، شراكة…)" : `${n} رسائل تحتاج أحد من الفريق`, url: "/inbox", tag: "inbox" });
  return n;
}

/** Snapchat (or any platform without a publisher) reached its time: someone has to post it from the phone. */
export async function alertManual(db: Db, manual: number): Promise<void> {
  if (manual) await notifyAll(db, { title: "ديناصور · انشره من جوالك", body: manual === 1 ? "منشور سناب جاهز: افتح اللوحة وانشره" : `${manual} منشورات جاهزة تنشرها من جوالك`, url: "/", tag: "manual" }).catch(() => 0);
}
