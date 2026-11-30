import { getPrefs } from "@/lib/prefs";
import { translator } from "@/lib/i18n";

/** Bean ground with the mascot; the form sits on the warm card. Shared by sign-in and invite. */
export async function AuthFrame({ children }: { children: (t: ReturnType<typeof translator>) => React.ReactNode }) {
  const p = await getPrefs();
  const t = translator(p.lang);
  return (
    <div className="auth">
      <div className="auth-art">
        <img className="mascot" src="/brand/02-wave.png" alt="" />
        <img className="word" src="/brand/wordmark-cream.png" alt={t("appName")} />
        <p>{t("appSub")}</p>
      </div>
      <div className="auth-card">{children(t)}</div>
    </div>
  );
}
