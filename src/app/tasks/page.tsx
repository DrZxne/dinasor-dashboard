import { Shell } from "@/components/Shell";
import { Segmented } from "@/components/Segmented";
import { TasksBoard } from "@/components/TasksBoard";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { listTasks } from "@/lib/tasks";
import { listUsers } from "@/lib/users";
import { riyadhDay } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const ctx = await pageCtx();
  const { lang, user, t } = ctx;
  const L = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const v = (await searchParams).v;
  const view = v === "open" || v === "done" ? v : "mine";
  const { db } = runtime();
  const users = listUsers(db).filter((u) => u.status === "active").map((u) => ({ id: u.id, name: u.name }));
  return (
    <Shell ctx={ctx}>
      <div className="page-head">
        <div><h1>{t("nav_tasks")}</h1><p>{L("وزّع العمل على الفريق: رسائل للمتابعة، منشورات للتصوير، أي شيء له موعد.", "Hand out work: messages to follow up, posts to film, anything with a due date.")}</p></div>
        <Segmented label={t("nav_tasks")} items={[
          { label: L("مهامي", "Mine"), href: "/tasks", active: view === "mine" },
          { label: L("كل المفتوحة", "All open"), href: "/tasks?v=open", active: view === "open" },
          { label: L("المنجزة", "Done"), href: "/tasks?v=done", active: view === "done" },
        ]} />
      </div>
      <TasksBoard lang={lang} tasks={listTasks(db, view, user.id)} users={users} me={user.id} today={riyadhDay(new Date())} canEdit={ctx.can("editor")} showForm={view !== "done"} />
    </Shell>
  );
}
