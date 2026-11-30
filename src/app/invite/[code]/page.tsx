import { AuthFrame } from "@/components/AuthFrame";
import InviteForm from "./InviteForm";

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <AuthFrame>
      {(t) => (
        <>
          <div><h1>{t("invite_title")}</h1><p className="muted">{t("invite_sub")}</p></div>
          <InviteForm code={code} labels={{ pin: t("pin"), again: t("pin_again"), start: t("start"), rule: t("pin_rule"), mismatch: t("pin_mismatch"), bad: t("invite_bad"), slow: t("login_slow") }} />
        </>
      )}
    </AuthFrame>
  );
}
