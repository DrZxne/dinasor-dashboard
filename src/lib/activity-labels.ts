import type { Lang } from "./i18n";

const LABEL: Record<string, [string, string]> = {
  "post.create": ["أنشأ منشورًا", "created a post"], "post.update": ["عدّل منشورًا", "edited a post"], "post.approve": ["اعتمد منشورًا", "approved a post"],
  "post.publish_now": ["طلب النشر الآن", "asked to publish now"], "post.manual_done": ["نشر على سناب يدويًا", "posted to Snapchat by hand"], "post.delete": ["حذف مسودة", "deleted a draft"],
  "team.add": ["أضاف شخصًا", "added a person"], "team.join": ["انضم للفريق", "joined the team"], "team.role": ["غيّر دورًا", "changed a role"], "team.disable": ["أوقف حسابًا", "disabled an account"],
  "team.enable": ["فعّل حسابًا", "enabled an account"], "team.reinvite": ["أرسل رابطًا جديدًا", "sent a new link"], "team.first_admin": ["أُنشئ أول مسؤول", "first admin created"], "team.recover_admin": ["استُعيد مسؤول", "admin recovered"],
  "connect.instagram": ["ربط إنستغرام", "connected Instagram"], "connect.x": ["ربط إكس", "connected X"], "connect.zernio": ["ربط Zernio", "connected Zernio"], "connect.remove": ["فصل حسابًا", "disconnected an account"],
  "settings.keys": ["حدّث مفاتيح التطبيقات", "updated app keys"],
  "settings.update": ["حدّث الإعدادات", "updated settings"], "inbox.reply": ["ردّ على رسالة", "replied"], "inbox.dismiss": ["تجاهل رسالة", "dismissed a message"],
  "asset.delete": ["حذف ملفًا من المكتبة", "deleted a library file"],
  "facts.add": ["أضاف معلومة جديدة", "logged an update"], "facts.archive": ["أرشف معلومة", "archived an update"], "plan.generate": ["جهّز خطة الأسبوع", "drafted the weekly plan"],
};

export const sayAction = (a: string, lang: Lang) => (LABEL[a] ? LABEL[a][lang === "ar" ? 0 : 1] : a);
