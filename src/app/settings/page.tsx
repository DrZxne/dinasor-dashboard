import { Shell } from "@/components/Shell";
import { PrefsSwitch, AccentSwitch } from "@/components/PrefsSwitch";
import { Connections } from "@/components/Connections";
import { SettingsExtras } from "@/components/SettingsExtras";
import { WhatsAppCard } from "@/components/WhatsAppCard";
import { getWaAccount, waSettings } from "@/lib/whatsapp";
import { getSetting } from "@/lib/repo";
import { backupDir } from "@/lib/backup";
import { pageCtx } from "@/lib/page";
import { runtime } from "@/lib/runtime";
import { getCred, CRED_KEYS, igLikesOk } from "@/lib/connect";
import { callbackUri } from "@/lib/oauth-routes";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, [string, string]> = {
  instagram_app_missing: ["أضف Instagram App ID وApp Secret أولًا (في الأسفل).", "Add the Instagram App ID and Secret first (below)."],
  x_app_missing: ["أضف X Client ID أولًا (في الأسفل).", "Add the X Client ID first (below)."],
  bad_state: ["انتهت محاولة الربط. حاول مرة أخرى.", "The connect attempt expired. Try again."],
  instagram_denied: ["لم تتم الموافقة في إنستغرام.", "Instagram access wasn't approved."], x_denied: ["لم تتم الموافقة في إكس.", "X access wasn't approved."],
  instagram_failed: ["تعذّر ربط إنستغرام:", "Couldn't connect Instagram:"], x_failed: ["تعذّر ربط إكس:", "Couldn't connect X:"],
  snapchat_failed: ["تعذّر ربط سناب شات:", "Couldn't connect Snapchat:"],
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await pageCtx();
  const { t, lang } = ctx;
  const sp = await searchParams;
  const { db, cfg } = runtime();
  const keys = Object.fromEntries(CRED_KEYS.map((k) => [k, !!getCred(db, cfg, k)])) as Record<(typeof CRED_KEYS)[number], boolean>;
  const banner = sp.connected ? { kind: "ok" as const, text: t("connected_as", { handle: sp.handle ?? sp.connected }) }
    : sp.error ? { kind: "bad" as const, text: `${ERRORS[sp.error]?.[lang === "ar" ? 0 : 1] ?? t("err_generic")} ${sp.detail ?? ""}` } : null;
  return (
    <Shell ctx={ctx}>
      <div className="page-head"><div><h1>{t("settings_title")}</h1></div></div>
      <div className="compose">
        <div className="stack">
          {banner && <p className={`alert ${banner.kind}`} role="status">{banner.text}</p>}
          <Connections lang={lang} isAdmin={ctx.can("admin")} lines={ctx.lines} keys={keys}
            redirects={{ instagram: callbackUri("instagram"), x: callbackUri("x") }} bundleSet={!!getSetting(db, "bundle_api_key")} igLikes={igLikesOk(db)} />
          <WhatsAppCard lang={lang} isAdmin={ctx.can("admin")} account={getWaAccount(db)} settings={waSettings(db)} zernio={keys.zernio_api_key}
            waiting={(db.prepare("SELECT COUNT(DISTINCT CASE WHEN kind='dm' AND conversation_id IS NOT NULL THEN 'c:'||conversation_id ELSE id END) n FROM inbox WHERE platform='whatsapp' AND status IN ('new','drafted','needs_owner','failed')").get() as { n: number }).n} />
        </div>
        <aside className="stack">
          <section className="panel stack">
            <h2>{t("prefs")}</h2>
            <div className="field"><span>{t("theme")} · {t("language")}</span>
              <PrefsSwitch full prefs={ctx.prefs} labels={{ light: t("theme_light"), dark: t("theme_dark"), system: t("theme_system"), lang: t("language") }} />
            </div>
            <div className="field"><span>{t("accent")}</span>
              <AccentSwitch value={ctx.prefs.accent} labels={{ sun: t("accent_sun"), kraft: t("accent_kraft"), sage: t("accent_sage") }} />
            </div>
          </section>
          <SettingsExtras lang={lang} isAdmin={ctx.can("admin")} aiSet={keys.anthropic_api_key} slackSet={!!getSetting(db, "slack_webhook")}
            infoSheet={getSetting(db, "info_sheet") ?? ""} autoSend={getSetting(db, "auto_send") === "on"} backupDir={backupDir(db, cfg.dataDir)} />
        </aside>
      </div>
    </Shell>
  );
}
