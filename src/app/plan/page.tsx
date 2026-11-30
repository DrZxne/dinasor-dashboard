import Link from "next/link";
import { Shell } from "@/components/Shell";
import { PlanButton } from "@/components/PlanButton";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { latestPlan } from "@/lib/plan";
import { getPost } from "@/lib/repo";
import { fmt } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function PlanPage() {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const { db } = runtime();
  const plan = latestPlan(db);
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("plan_title")}</h1><p>{plan ? `${t("plan_for")} ${fmt(lang, `${plan.weekStart}T12:00:00Z`, { day: "numeric", month: "long" })}` : t("plan_none")}</p></div>
        {ctx.can("editor") && <PlanButton labels={{ make: t("plan_make"), making: t("plan_making"), err: t("err_generic") }} />}
      </div>
      {plan?.note && <p className="alert wait" style={{ maxWidth: 820, marginBottom: 14 }} dir="auto">{plan.note}</p>}
      <div className="stack" style={{ maxWidth: 820 }}>
        {plan?.items.map((it, i) => {
          const post = it.postId ? getPost(db, it.postId) : null;
          return (
            <article key={i} className="panel stack" style={{ gap: 8 }}>
              <div className="row" style={{ padding: 0 }}>
                <div><span className="kind">{t(`k_${it.kind}` as "k_post")}</span> · <span className="num">{fmt(lang, `${it.day}T12:00:00Z`, { weekday: "long", day: "numeric", month: "short" })} {it.time}</span>
                  <p className="muted" style={{ fontSize: ".82rem" }}>{it.why}</p></div>
                {post ? <span className={`chip ${post.status === "draft" ? "pending" : "published"}`}><span className="dot" />{t(`s_${post.status}` as "s_draft")}</span> : it.error ? <span className="chip failed">{it.error.slice(0, 40)}</span> : null}
              </div>
              {it.fields.length > 0 && <p dir="auto"><b>{it.fields.find((f) => f.name === "headline" || f.name === "question" || f.name === "statement" || f.name === "term")?.value}</b></p>}
              {it.caption && <p dir="auto">{it.caption}</p>}
              {it.script && <details><summary className="muted">{t("script")}</summary><p dir="auto" style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{it.script}</p></details>}
              {post && <div className="actions-bar"><Link className="btn sm primary" href={`/posts/${post.id}`}>{t("open_post")}</Link></div>}
            </article>
          );
        })}
      </div>
    </Shell>
  );
}
