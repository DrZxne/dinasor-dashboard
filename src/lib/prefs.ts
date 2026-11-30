import { cookies } from "next/headers";
import type { Lang } from "./i18n";

export type ThemeMode = "light" | "dark" | "system";
export type Accent = "sun" | "kraft" | "sage";
export type Prefs = { lang: Lang; theme: ThemeMode; accent: Accent };
export const PREF_COOKIES = { lang: "dino_lang", theme: "dino_theme", accent: "dino_accent" } as const;

/** Per-device preferences (language, light/dark, accent), set from the shell. */
export async function getPrefs(): Promise<Prefs> {
  const c = await cookies();
  const lang = c.get(PREF_COOKIES.lang)?.value === "en" ? "en" : "ar";
  const t = c.get(PREF_COOKIES.theme)?.value;
  const a = c.get(PREF_COOKIES.accent)?.value;
  return { lang, theme: t === "light" || t === "dark" ? t : "system", accent: a === "kraft" || a === "sage" ? a : "sun" };
}
