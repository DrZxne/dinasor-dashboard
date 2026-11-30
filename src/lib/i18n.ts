export type Lang = "ar" | "en";

const ar = {
  appName: "ديناصور", appSub: "لوحة التواصل",
  nav_today: "اليوم", nav_calendar: "التقويم", nav_compose: "منشور جديد", nav_activity: "السجل", nav_team: "الفريق", nav_settings: "الإعدادات",
  signOut: "تسجيل الخروج", language: "اللغة", theme: "المظهر", theme_light: "فاتح", theme_dark: "داكن", theme_system: "تلقائي",
  accent: "لون التمييز", accent_sun: "دوّار الشمس", accent_kraft: "كرافت", accent_sage: "مريمية",
  login_title: "أهلًا بعودتك", login_sub: "ادخل باسمك ورمزك", name: "الاسم", pin: "رمز الدخول", signIn: "دخول",
  login_wrong: "الاسم أو الرمز غير صحيح", login_slow: "محاولات كثيرة، انتظر دقيقة",
  invite_title: "أهلًا بك في فريق ديناصور", invite_sub: "اختر رمز دخول من ٤ إلى ٨ أرقام. ستستخدمه مع اسمك في كل مرة.",
  pin_again: "أعد كتابة الرمز", start: "ابدأ", pin_rule: "الرمز من ٤ إلى ٨ أرقام", pin_mismatch: "الرمزان غير متطابقين",
  invite_bad: "الرابط غير صالح أو انتهى. اطلب رابطًا جديدًا من المسؤول.",
  needs_you: "يحتاجك الآن", all_clear: "كل شيء يسير وحده", all_clear_sub: "لا شيء يحتاجك الآن. المنشورات المجدولة ستُنشر في وقتها.",
  today_posts: "منشورات اليوم", nothing_today: "لا منشورات اليوم", line_status: "حالة الخطوط",
  t_approve: "بانتظار اعتمادك", t_manual: "انشرها على سناب من جوالك", t_failed: "تعذّر النشر", t_missed: "فاتها موعدها", t_reconnect: "الربط انتهى",
  a_review: "راجع واعتمد", a_share: "شارك على سناب", a_done: "تم النشر", a_publish_now: "انشر الآن", a_fix: "أعد الربط", a_open: "افتح",
  review_all: "راجع الكل", more: "المزيد",
  st_on_time: "يعمل", st_stopped: "متوقف", st_off: "غير مربوط", st_hand: "يدوي",
  k_post: "منشور", k_story: "ستوري", k_reel: "ريلز", k_video: "فيديو",
  s_draft: "مسودة", s_approved: "معتمد", s_scheduled: "مجدول", s_publishing: "يُنشر", s_published: "نُشر", s_partial: "نُشر جزئيًا", s_failed: "فشل", s_missed: "فات موعده",
  ts_pending: "بالانتظار", ts_publishing: "يُنشر", ts_published: "نُشر", ts_failed: "فشل", ts_manual: "يدوي",
  week: "أسبوع", month: "شهر", prev: "السابق", next: "التالي", this_week: "هذا الأسبوع", drag_hint: "اسحب المنشور إلى يوم آخر لتغيير موعده",
  compose_title: "منشور جديد", kind: "النوع", platforms: "المنصات", visual: "الصورة", template: "قالب", upload: "رفع ملف", caption: "النص",
  when: "الموعد", date: "التاريخ", time: "الوقت (الرياض)", save_draft: "حفظ كمسودة", approve: "اعتماد وجدولة",
  render: "أنشئ الصورة", rendering: "جارٍ الإنشاء…", uploading: "جارٍ الرفع…", choose_file: "اختر صورة أو فيديو",
  evergreen_block: "احذف الأسعار والأرقام قبل الاعتماد:", evergreen_ok: "النص خالٍ من الأسعار والأرقام",
  tiktok_consent: "راجعت المعاينة وأوافق على نشرها على تيك توك", x_limit: "حد إكس ٢٨٠ حرفًا",
  snap_note: "سناب يُنشر يدويًا الآن: سيظهر لك تذكير بمشاركته من جوالك.", story_no_caption: "الستوري بدون نص مكتوب",
  saved: "تم الحفظ", approved_ok: "تم الاعتماد والجدولة", stale: "عدّله {name}، حدّث الصفحة",
  post_title: "المنشور", edit: "تعديل", save: "حفظ", delete: "حذف", cancel: "إلغاء", history: "السجل", created_by: "أنشأه", approved_by: "اعتمده",
  confirm_delete: "حذف هذه المسودة نهائيًا؟",
  team_title: "الفريق", add_person: "إضافة شخص", role: "الدور", r_admin: "مسؤول", r_editor: "محرر", r_viewer: "مشاهد",
  r_admin_d: "يدير الفريق والربط والمفاتيح", r_editor_d: "يكتب ويعتمد ويجدول", r_viewer_d: "يطّلع فقط",
  u_invited: "مدعو", u_active: "نشط", u_disabled: "موقوف", disable: "إيقاف", enable: "تفعيل", new_link: "رابط جديد",
  invite_ready: "أرسل هذا الرابط لـ{name}. صالح لمدة ٢٤ ساعة ولمرة واحدة.", copy: "نسخ", copied: "تم النسخ",
  tailscale_note: "يحتاج أيضًا تطبيق Tailscale على جواله: أضف بريده من لوحة Tailscale ← Users ← Invite.",
  you: "أنت", handoff: "تسليم اللوحة لشخص آخر",
  handoff_1: "أضف الشخص الجديد بدور مسؤول وأرسل له الرابط", handoff_2: "تأكد أنه دخل بنجاح", handoff_3: "انقل ملكية الحسابات الخارجية (Meta، X، Zernio، Anthropic، Tailscale) لبريد الشركة أو أضفه مسؤولًا فيها", handoff_4: "أوقف حسابك من هذه الصفحة",
  activity_title: "السجل", activity_empty: "لا نشاط بعد",
  settings_title: "الإعدادات", connections: "الحسابات المربوطة", connect: "ربط", reconnect: "إعادة ربط", disconnect: "فصل", connected_as: "مربوط: @{handle}",
  zernio_key: "مفتاح Zernio", zernio_check: "تحقق واربط", app_keys: "مفاتيح التطبيقات", keys_note: "تُحفظ على جهاز الشركة فقط ولا تُعرض مرة أخرى.",
  ig_app_id: "Instagram App ID", ig_app_secret: "Instagram App Secret", x_client_id: "X Client ID", x_client_secret: "X Client Secret",
  is_set: "محفوظ", not_set: "غير محفوظ", save_keys: "حفظ المفاتيح", redirect_uris: "روابط العودة (للصقها في إعدادات Meta وX)",
  snap_manual_note: "سناب شات غير متاح عبر Zernio حتى توافق Snap. المنشورات تصلك كمهمة لمشاركتها من جوالك.",
  prefs: "تفضيلاتك", viewer_note: "لديك صلاحية الاطلاع فقط.", advanced: "متقدم: مفاتيح تطبيقات Meta وX (غير مطلوبة الآن)", x_paused: "متوقف مؤقتًا — يحتاج تطبيق مطوّر من X", not_connected_hint: "غير مربوط بعد",
  err_generic: "حدث خطأ، حاول مرة أخرى", demo_none: "",
};

export type Dict = typeof ar;

const en: Dict = {
  appName: "Dinasor", appSub: "Social desk",
  nav_today: "Today", nav_calendar: "Calendar", nav_compose: "New post", nav_activity: "Activity", nav_team: "Team", nav_settings: "Settings",
  signOut: "Sign out", language: "Language", theme: "Appearance", theme_light: "Light", theme_dark: "Dark", theme_system: "Auto",
  accent: "Accent", accent_sun: "Sunflower", accent_kraft: "Kraft", accent_sage: "Sage",
  login_title: "Welcome back", login_sub: "Sign in with your name and PIN", name: "Name", pin: "PIN", signIn: "Sign in",
  login_wrong: "Wrong name or PIN", login_slow: "Too many tries, wait a minute",
  invite_title: "Welcome to the Dinasor team", invite_sub: "Choose a 4–8 digit PIN. You'll use it with your name every time.",
  pin_again: "Type the PIN again", start: "Start", pin_rule: "PIN must be 4–8 digits", pin_mismatch: "The PINs don't match",
  invite_bad: "This link is invalid or expired. Ask an admin for a new one.",
  needs_you: "Needs you", all_clear: "Everything is running on its own", all_clear_sub: "Nothing needs you right now. Scheduled posts will go out on time.",
  today_posts: "Today's posts", nothing_today: "No posts today", line_status: "Line status",
  t_approve: "Waiting for your approval", t_manual: "Post this on Snapchat from your phone", t_failed: "Couldn't publish", t_missed: "Missed its time", t_reconnect: "Connection expired",
  a_review: "Review & approve", a_share: "Share to Snapchat", a_done: "Done, posted", a_publish_now: "Publish now", a_fix: "Reconnect", a_open: "Open",
  review_all: "Review all", more: "More",
  st_on_time: "Running", st_stopped: "Stopped", st_off: "Not connected", st_hand: "By hand",
  k_post: "Post", k_story: "Story", k_reel: "Reel", k_video: "Video",
  s_draft: "Draft", s_approved: "Approved", s_scheduled: "Scheduled", s_publishing: "Publishing", s_published: "Published", s_partial: "Partly published", s_failed: "Failed", s_missed: "Missed",
  ts_pending: "Waiting", ts_publishing: "Publishing", ts_published: "Published", ts_failed: "Failed", ts_manual: "By hand",
  week: "Week", month: "Month", prev: "Previous", next: "Next", this_week: "This week", drag_hint: "Drag a post to another day to reschedule it",
  compose_title: "New post", kind: "Type", platforms: "Platforms", visual: "Visual", template: "Template", upload: "Upload", caption: "Caption",
  when: "When", date: "Date", time: "Time (Riyadh)", save_draft: "Save draft", approve: "Approve & schedule",
  render: "Make the image", rendering: "Rendering…", uploading: "Uploading…", choose_file: "Choose an image or video",
  evergreen_block: "Remove prices and numbers before approving:", evergreen_ok: "No prices or numbers in the text",
  tiktok_consent: "I checked the preview and agree to post it on TikTok", x_limit: "X allows 280 characters",
  snap_note: "Snapchat is posted by hand for now: you'll get a reminder to share it from your phone.", story_no_caption: "Stories have no written caption",
  saved: "Saved", approved_ok: "Approved and scheduled", stale: "{name} edited this, reload the page",
  post_title: "Post", edit: "Edit", save: "Save", delete: "Delete", cancel: "Cancel", history: "History", created_by: "Created by", approved_by: "Approved by",
  confirm_delete: "Delete this draft for good?",
  team_title: "Team", add_person: "Add person", role: "Role", r_admin: "Admin", r_editor: "Editor", r_viewer: "Viewer",
  r_admin_d: "Manages team, connections and keys", r_editor_d: "Writes, approves and schedules", r_viewer_d: "Can look, not change",
  u_invited: "Invited", u_active: "Active", u_disabled: "Disabled", disable: "Disable", enable: "Enable", new_link: "New link",
  invite_ready: "Send this link to {name}. It works once, for 24 hours.", copy: "Copy", copied: "Copied",
  tailscale_note: "They also need the Tailscale app on their phone: add their email in the Tailscale admin → Users → Invite.",
  you: "You", handoff: "Hand the dashboard to someone else",
  handoff_1: "Add the new person as Admin and send them the link", handoff_2: "Check they can sign in", handoff_3: "Move the outside accounts (Meta, X, Zernio, Anthropic, Tailscale) to the company email or make them an admin there", handoff_4: "Disable your own account here",
  activity_title: "Activity", activity_empty: "No activity yet",
  settings_title: "Settings", connections: "Connected accounts", connect: "Connect", reconnect: "Reconnect", disconnect: "Disconnect", connected_as: "Connected: @{handle}",
  zernio_key: "Zernio key", zernio_check: "Check & connect", app_keys: "App keys", keys_note: "Stored only on the company PC and never shown again.",
  ig_app_id: "Instagram App ID", ig_app_secret: "Instagram App Secret", x_client_id: "X Client ID", x_client_secret: "X Client Secret",
  is_set: "Saved", not_set: "Not saved", save_keys: "Save keys", redirect_uris: "Redirect URLs (paste into the Meta and X app settings)",
  snap_manual_note: "Snapchat isn't available through Zernio until Snap approves it. Posts reach you as a task to share from your phone.",
  prefs: "Your preferences", viewer_note: "You have view-only access.", advanced: "Advanced: Meta and X app keys (not needed now)", x_paused: "Paused — needs an X developer app", not_connected_hint: "Not connected yet",
  err_generic: "Something went wrong, try again", demo_none: "",
};

export const DICTS: Record<Lang, Dict> = { ar, en };
export type TKey = keyof Dict;

export function translator(lang: Lang) {
  const d = DICTS[lang];
  return (k: TKey, vars?: Record<string, string>) => {
    let s = d[k] ?? ar[k] ?? k;
    if (vars) for (const [n, v] of Object.entries(vars)) s = s.replace(`{${n}}`, v);
    return s;
  };
}

export const TZ = "Asia/Riyadh";
/** Gregorian calendar and Latin digits for times in both languages (what Saudi apps do); month and day names localized. */
export const locale = (lang: Lang) => (lang === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB");
export function fmt(lang: Lang, iso: string | Date, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, ...opts }).format(typeof iso === "string" ? new Date(iso) : iso);
}
export const fmtTime = (lang: Lang, iso: string) => fmt(lang, iso, { hour: "2-digit", minute: "2-digit", hour12: false });
/** YYYY-MM-DD of a moment in Riyadh. */
export function riyadhDay(d: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(typeof d === "string" ? new Date(d) : d);
}
/** UTC ISO for a Riyadh wall-clock date + time (Riyadh is UTC+3 all year, no DST). */
export function riyadhToIso(day: string, time: string): string {
  return new Date(`${day}T${time}:00+03:00`).toISOString();
}
