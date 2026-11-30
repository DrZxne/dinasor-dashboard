import { redirect } from "next/navigation";
import { runtime } from "./runtime";
import { currentUser } from "./current";
import { getPrefs, type Prefs } from "./prefs";
import { translator, type Lang } from "./i18n";
import { getAccount, needsYou, type Platform } from "./repo";
import { can, type Role, type User } from "./users";

export type LineState = "on" | "stopped" | "off" | "hand";
export type Line = { platform: Platform; state: LineState; handle: string | null };
export const PLATFORMS: Platform[] = ["instagram", "x", "tiktok", "snapchat"];
export const PLATFORM_LABEL: Record<Platform, string> = { instagram: "Instagram", x: "X", tiktok: "TikTok", snapchat: "Snapchat" };

export function lines(): Line[] {
  const { db } = runtime();
  return PLATFORMS.map((p) => {
    const a = getAccount(db, p);
    const state: LineState = a?.status === "connected" ? "on" : a?.status === "reconnect_needed" ? "stopped" : p === "snapchat" ? "hand" : "off";
    return { platform: p, state, handle: a?.handle ?? null };
  });
}

export type PageCtx = { user: User; prefs: Prefs; lang: Lang; t: ReturnType<typeof translator>; needsCount: number; lines: Line[]; can: (r: Role) => boolean };

/** Every signed-in page starts here: the person (or a redirect to /login), their prefs, and the shell's data. */
export async function pageCtx(min: Role = "viewer"): Promise<PageCtx> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!can(user, min)) redirect("/");
  const prefs = await getPrefs();
  return {
    user, prefs, lang: prefs.lang, t: translator(prefs.lang),
    needsCount: needsYou(runtime().db).length, lines: lines(), can: (r) => can(user, r),
  };
}
