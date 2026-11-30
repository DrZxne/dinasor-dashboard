"use client";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import type { Prefs, ThemeMode, Accent } from "@/lib/prefs";

const YEAR = 60 * 60 * 24 * 365;
export function setPref(name: "dino_lang" | "dino_theme" | "dino_accent", value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=${YEAR}; samesite=lax; secure`;
}

/** Theme and language for this device; applied instantly, then the server re-renders text in the new language. */
export function PrefsSwitch({ prefs, labels, full }: { prefs: Prefs; labels: { light: string; dark: string; system: string; lang: string }; full?: boolean }) {
  const router = useRouter();
  const theme = (m: ThemeMode) => { setPref("dino_theme", m); document.documentElement.dataset.theme = m; router.refresh(); };
  const lang = (l: "ar" | "en") => { setPref("dino_lang", l); router.refresh(); };
  return (
    <div className="prefs" style={full ? { padding: 0, flexWrap: "wrap" } : undefined}>
      <div className="seg" role="group" aria-label="Theme">
        {(["light", "dark", "system"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={prefs.theme === m} onClick={() => theme(m)} title={labels[m]}>
            <Icon name={m === "light" ? "sun" : m === "dark" ? "moon" : "auto"} size="sm" />{full ? labels[m] : <span className="sr">{labels[m]}</span>}
          </button>
        ))}
      </div>
      <div className="seg" role="group" aria-label={labels.lang}>
        <button type="button" aria-pressed={prefs.lang === "ar"} onClick={() => lang("ar")} lang="ar">عربي</button>
        <button type="button" aria-pressed={prefs.lang === "en"} onClick={() => lang("en")} lang="en">EN</button>
      </div>
    </div>
  );
}

export function AccentSwitch({ value, labels }: { value: Accent; labels: Record<Accent, string> }) {
  const router = useRouter();
  const pick = (a: Accent) => { setPref("dino_accent", a); document.documentElement.dataset.accent = a; router.refresh(); };
  const sw: Record<Accent, string> = { sun: "#FFC425", kraft: "#CDA06A", sage: "#8BA88A" };
  return (
    <div className="pick" role="group">
      {(Object.keys(sw) as Accent[]).map((a) => (
        <button key={a} type="button" aria-pressed={value === a} onClick={() => pick(a)}>
          <span style={{ width: 14, height: 14, borderRadius: "50%", background: sw[a], display: "inline-block" }} />{labels[a]}
        </button>
      ))}
    </div>
  );
}
