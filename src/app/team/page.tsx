import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { TeamManager } from "@/components/TeamManager";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listUsers } from "@/lib/users";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const ctx = await pageCtx();
  const { t, lang, user } = ctx;
  const users = listUsers(runtime().db).map((u) => ({ id: u.id, name: u.name, role: u.role, status: u.status }));
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("team_title")}</h1></div></div>
      <div className="compose">
        <TeamManager lang={lang} me={user.id} isAdmin={ctx.can("admin")} users={users} />
        <aside className="stack">
          <section className="panel">
            <div className="section-title"><Icon name="handoff" /><h2>{t("handoff")}</h2></div>
            <ol className="steps">
              <li>{t("handoff_1")}</li><li>{t("handoff_2")}</li><li>{t("handoff_3")}</li><li>{t("handoff_4")}</li>
            </ol>
          </section>
          <section className="panel">
            <h2>{t("role")}</h2>
            <div className="rows">
              {(["admin", "editor", "viewer"] as const).map((r) => (
                <div key={r} className="row"><div><b>{t(`r_${r}`)}</b><p className="muted" style={{ fontSize: ".88rem" }}>{t(`r_${r}_d`)}</p></div></div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </Shell>
  );
}
