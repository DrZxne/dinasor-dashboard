import { redirect } from "next/navigation";
import { runtime } from "./runtime";
import { currentUser } from "./current";
import { getPrefs, type Prefs } from "./prefs";
import { translator, type Lang } from "./i18n";
import { needsYou } from "./repo";
import { can, type Role, type User } from "./users";
import { inboxWaiting } from "./inbox";
import { openTaskCount } from "./tasks";

export { lines, PLATFORMS, PLATFORM_LABEL, type Line, type LineState } from "./lines";
import { lines, type Line } from "./lines";

export type PageCtx = { user: User; prefs: Prefs; lang: Lang; t: ReturnType<typeof translator>; needsCount: number; inboxCount: number; tasksCount: number; lines: Line[]; can: (r: Role) => boolean };

/** Every signed-in page starts here: the person (or a redirect to /login), their prefs, and the shell's data. */
export async function pageCtx(min: Role = "viewer"): Promise<PageCtx> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!can(user, min)) redirect("/");
  const prefs = await getPrefs();
  return {
    user, prefs, lang: prefs.lang, t: translator(prefs.lang),
    needsCount: needsYou(runtime().db).length, inboxCount: inboxWaiting(runtime().db), tasksCount: openTaskCount(runtime().db, user.id), lines: lines(), can: (r) => can(user, r),
  };
}
