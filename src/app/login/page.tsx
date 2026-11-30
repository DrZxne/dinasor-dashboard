import { AuthFrame } from "@/components/AuthFrame";
import LoginForm from "./LoginForm";

export default async function LoginPage() {
  return (
    <AuthFrame>
      {(t) => (
        <>
          <div><h1>{t("login_title")}</h1><p className="muted">{t("login_sub")}</p></div>
          <LoginForm labels={{ name: t("name"), pin: t("pin"), signIn: t("signIn"), wrong: t("login_wrong"), slow: t("login_slow") }} />
        </>
      )}
    </AuthFrame>
  );
}
