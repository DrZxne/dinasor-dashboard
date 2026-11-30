import Link from "next/link";
import { Shell } from "@/components/Shell";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listActivity, type Activity } from "@/lib/activity";
import { fmt } from "@/lib/i18n";
import { sayAction } from "@/lib/activity-labels";

export const dynamic = "force-dynamic";


export default async function ActivityPage() {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const items: Activity[] = listActivity(runtime().db, { limit: 200 });
  const say = (a: string) => sayAction(a, lang);
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("activity_title")}</h1></div></div>
      <section className="panel" style={{ maxWidth: 860 }}>
        {items.length === 0 && <p className="muted">{t("activity_empty")}</p>}
        <div className="feed">
          {items.map((a) => (
            <div key={a.id} className="ev">
              <span className="avatar">{a.userName ? [...a.userName][0] : "·"}</span>
              <span><b>{a.userName ?? (lang === "ar" ? "النظام" : "System")}</b> {say(a.action)}
                {a.subjectType === "post" && a.subjectId && <> · <Link href={`/posts/${a.subjectId}`}>{t("a_open")}</Link></>}
                {a.details && typeof a.details.platform === "string" && <span className="muted"> · {a.details.platform}</span>}
              </span>
              <time className="num" dateTime={a.at}>{fmt(lang, a.at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })}</time>
            </div>
          ))}
        </div>
      </section>
    </Shell>
  );
}
