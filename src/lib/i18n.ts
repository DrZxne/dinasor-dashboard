export type Lang = "ar" | "en";

const ar = {
  appName: "ديناصور", appSub: "لوحة التواصل",
  nav_today: "اليوم", nav_calendar: "التقويم", nav_compose: "منشور جديد", nav_activity: "السجل", nav_team: "الفريق", nav_settings: "الإعدادات",
  signOut: "تسجيل الخروج", language: "اللغة", theme: "المظهر", theme_light: "فاتح", theme_dark: "داكن", theme_system: "تلقائي",
  accent: "لون التمييز", accent_sun: "دوّار الشمس", accent_kraft: "كرافت", accent_sage: "مريمية",
  login_title: "أهلًا بعودتك", login_sub: "ادخل باسمك ورمزك", name: "الاسم", pin: "رمز الدخول", signIn: "دخول",
  login_wrong: "الاسم أو الرمز غير صحيح", login_slow: "محاولات كثيرة، انتظر دقيقة",
  invite_title: "أهلًا بك في فريق ديناصور", invite_sub: "اختر رمز دخول من ٦ إلى ٨ أرقام. ستستخدمه مع اسمك في كل مرة.",
  pin_again: "أعد كتابة الرمز", start: "ابدأ", pin_rule: "الرمز من ٦ إلى ٨ أرقام", pin_mismatch: "الرمزان غير متطابقين",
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
  render: "أنشئ الصورة", rendering: "جارٍ الإنشاء…", uploading: "جارٍ الرفع…", choose_file: "اختر صورة أو فيديو", drop_title: "اسحب الملف هنا أو اضغط للاختيار", drop_any: "صورة أو فيديو · PNG أو JPG أو MP4", drop_photo: "صورة · PNG أو JPG أو WEBP", drop_video: "فيديو · MP4 أو MOV",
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
  nav_inbox: "الرسائل", nav_overview: "نظرة عامة", nav_plan: "خطة الأسبوع", nav_facts: "الجديد", nav_cafes: "المقاهي", nav_more: "المزيد",
  nav_tasks: "المهام", nav_campaigns: "الحملات", nav_library: "مكتبة الوسائط", nav_reports: "التقارير",
  g_engage: "التفاعل", g_publish: "النشر", g_analyze: "التحليل", g_workspace: "مساحة العمل",
  inbox_title: "التعليقات والرسائل", f_needs: "تحتاجك", f_auto: "أُرسلت تلقائيًا", f_all: "الكل", refresh: "تحديث", send: "إرسال", dismiss: "تجاهل", open_app: "افتح في التطبيق",
  inbox_empty: "لا شيء ينتظر الرد", wait_owner: "ينتظر قرارك", drafted_ai: "مسودة جاهزة", sent_label: "أُرسل", failed_label: "تعذّر الإرسال", comment_on: "تعليق على", dm_label: "رسالة خاصة",
  no_ai_note: "أضف مفتاح Anthropic في الإعدادات لتظهر مسودات الردود تلقائيًا.", learning_note: "وضع التعلّم: لا يُرسل شيء تلقائيًا، وكل تعديل منك يصير مثالًا يتعلم منه.",
  overview_title: "الأرقام", followers: "المتابعون", views: "المشاهدات", likes: "الإعجابات", comments: "التعليقات", shares: "المشاركات", platform: "المنصة", total: "المجموع",
  last7: "آخر ٧ أيام", vs_last_week: "مقارنة بالأسبوع الماضي", top_posts: "أفضل المنشورات", weekly_report: "التقرير الأسبوعي", write_report: "اكتب التقرير الآن",
  no_data: "لا أرقام بعد. اضغط تحديث بعد ربط الحسابات.", updated_at: "آخر تحديث",
  plan_title: "خطة الأسبوع", plan_make: "جهّز خطة الأسبوع القادم", plan_making: "Claude يجهّز الخطة… قد تأخذ دقيقة", plan_none: "لا توجد خطة بعد. تُجهَّز تلقائيًا كل أحد الساعة ٨ مساءً.", script: "السكربت", open_post: "افتح المسودة", plan_for: "أسبوع",
  facts_title: "الجديد في ديناصور", facts_sub: "سطر واحد لكل تغيير: مقهى جديد، عرض، تغيير. الردود والخطط تقرأ من هنا.", facts_ph: "مثال: أضفنا مقهى X في الخبر", facts_add: "أضف", facts_archive: "أرشفة", facts_expired: "انتهى",
  more_title: "المزيد",
  ai_key: "مفتاح Anthropic (للردود والخطط)", slack: "Slack", slack_ph: "https://hooks.slack.com/services/…", slack_note: "رابط Incoming Webhook لقناة التقارير. نرسل رسالة تجربة عند الحفظ.",
  info_sheet: "ورقة المعلومات", info_sheet_note: "المقاهي، الأسئلة الشائعة، أي معلومة تحتاجها الردود. لا تكتب الأسعار هنا.", auto_send: "الإرسال التلقائي للردود البسيطة", auto_send_note: "يعمل فقط بعد أسبوعين من وضع التعلّم، وللمديح والأسئلة البسيطة فقط. الشكاوى تنتظرك دائمًا.",
  notifications: "الإشعارات", enable_push: "فعّل الإشعارات على هذا الجهاز", push_on: "مفعّلة على هذا الجهاز", push_test: "أرسل تجربة", push_ios: "على الآيفون: أضف اللوحة للشاشة الرئيسية أولًا ثم افتحها من هناك.",
  backups: "النسخ الاحتياطي", backup_now: "انسخ الآن", backup_note: "نسخة كل ليلة الساعة ٣ فجرًا. المجلد:", on: "تشغيل", off: "إيقاف",
};

export type Dict = typeof ar;

const en: Dict = {
  appName: "Dinasor", appSub: "Social desk",
  nav_today: "Today", nav_calendar: "Calendar", nav_compose: "New post", nav_activity: "Activity", nav_team: "Team", nav_settings: "Settings",
  signOut: "Sign out", language: "Language", theme: "Appearance", theme_light: "Light", theme_dark: "Dark", theme_system: "Auto",
  accent: "Accent", accent_sun: "Sunflower", accent_kraft: "Kraft", accent_sage: "Sage",
  login_title: "Welcome back", login_sub: "Sign in with your name and PIN", name: "Name", pin: "PIN", signIn: "Sign in",
  login_wrong: "Wrong name or PIN", login_slow: "Too many tries, wait a minute",
  invite_title: "Welcome to the Dinasor team", invite_sub: "Choose a 6–8 digit PIN. You'll use it with your name every time.",
  pin_again: "Type the PIN again", start: "Start", pin_rule: "PIN must be 6–8 digits", pin_mismatch: "The PINs don't match",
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
  render: "Make the image", rendering: "Rendering…", uploading: "Uploading…", choose_file: "Choose an image or video", drop_title: "Drop a file here or press to choose", drop_any: "Photo or video · PNG, JPG or MP4", drop_photo: "Photo · PNG, JPG or WEBP", drop_video: "Video · MP4 or MOV",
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
  nav_inbox: "Inbox", nav_overview: "Overview", nav_plan: "Weekly plan", nav_facts: "What's new", nav_cafes: "Cafés", nav_more: "More",
  nav_tasks: "Tasks", nav_campaigns: "Campaigns", nav_library: "Asset library", nav_reports: "Reports",
  g_engage: "Engage", g_publish: "Publish", g_analyze: "Analyze", g_workspace: "Workspace",
  inbox_title: "Comments and messages", f_needs: "Needs you", f_auto: "Auto-sent", f_all: "All", refresh: "Refresh", send: "Send", dismiss: "Dismiss", open_app: "Open in app",
  inbox_empty: "Nothing waiting for a reply", wait_owner: "Waiting for you", drafted_ai: "Draft ready", sent_label: "Sent", failed_label: "Couldn't send", comment_on: "Comment on", dm_label: "Direct message",
  no_ai_note: "Add the Anthropic key in Settings to get reply drafts automatically.", learning_note: "Learning mode: nothing is sent automatically, and every edit you make becomes an example.",
  overview_title: "Overview", followers: "Followers", views: "Views", likes: "Likes", comments: "Comments", shares: "Shares", platform: "Platform", total: "Total",
  last7: "Last 7 days", vs_last_week: "vs last week", top_posts: "Top posts", weekly_report: "Weekly report", write_report: "Write the report now",
  no_data: "No numbers yet. Press Refresh once accounts are connected.", updated_at: "Updated",
  plan_title: "Weekly plan", plan_make: "Draft next week now", plan_making: "Claude is drafting the plan… this can take a minute", plan_none: "No plan yet. It's drafted automatically every Sunday at 20:00.", script: "Script", open_post: "Open draft", plan_for: "Week of",
  facts_title: "What's new at Dinasor", facts_sub: "One line per change: new café, promo, anything. Replies and plans read from here.", facts_ph: "e.g. Added Café X in Khobar", facts_add: "Add", facts_archive: "Archive", facts_expired: "Ended",
  more_title: "More",
  ai_key: "Anthropic key (replies and plans)", slack: "Slack", slack_ph: "https://hooks.slack.com/services/…", slack_note: "Incoming Webhook URL for the reports channel. We send a test message when you save.",
  info_sheet: "Info sheet", info_sheet_note: "Cafés, FAQ, anything replies need to know. Don't put prices here.", auto_send: "Auto-send simple replies", auto_send_note: "Only after the 2-week learning mode, and only praise and simple questions. Complaints always wait for you.",
  notifications: "Notifications", enable_push: "Turn on notifications on this device", push_on: "On for this device", push_test: "Send a test", push_ios: "On iPhone: add the dashboard to the Home Screen first, then open it from there.",
  backups: "Backups", backup_now: "Back up now", backup_note: "Nightly at 03:00. Folder:", on: "On", off: "Off",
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
