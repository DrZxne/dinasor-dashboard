# Handing over the Dinasor dashboard / تسليم لوحة ديناصور

**Dashboard:** https://desktop-8lhbipg.tailde23ed.ts.net:7443 (company devices on Tailscale only)

## Add a teammate / إضافة زميل
1. **Dashboard:** Team → Add person → pick a role → send the invite link (works once, 24 h). They choose their own PIN.
   الفريق ← إضافة شخص ← اختر الدور ← أرسل الرابط (صالح مرة واحدة ولمدة ٢٤ ساعة). يختار رمزه بنفسه.
2. **Tailscale:** https://login.tailscale.com/admin/users → Invite users → their email. They install Tailscale on their phone and sign in.
   أضف بريده في لوحة Tailscale ← Users ← Invite، ثم يثبّت التطبيق على جواله.
3. **Phone app:** open the link in Safari/Chrome → Share → Add to Home Screen.

Roles: **Admin** manages people, connections and keys · **Editor** writes, approves, schedules · **Viewer** looks only.

## Hand the whole thing to someone else / تسليم اللوحة بالكامل
1. Add them as **Admin** and check they can sign in.
2. Move or share every outside account (all should already use the company email):
   - Meta developer app (Instagram) → App roles → add them as Admin.
   - X developer account → add them, or hand over the company login.
   - Zernio → Team → invite them as owner/admin.
   - Anthropic console → Organization → Members → Admin.
   - Tailscale → make them an Admin of the tailnet.
   - Slack webhook (when added) → their workspace access.
3. Keep **two admins** at all times where a service allows it.
4. Disable your own dashboard account (Team → Disable). Your history stays in Activity.

## If nobody can sign in / إذا لم يستطع أحد الدخول
On the PC: double-click `ADD-ADMIN.bat` in the dashboard folder, type a name and a new PIN. An existing name gets the new PIN and becomes an admin.

## Running it / التشغيل
- Starts by itself when Windows logs in (task "Dinasor Dashboard"). Keep the PC on and plugged in.
- After updating the code (`git pull`), double-click `SETUP.bat`. It keeps all settings.
- Logs: `data\logs\server.log`. Data and media: `data\` (back this folder up).
- Remove: `powershell -File scripts\uninstall.ps1` (removes autostart and only Dinasor's own Tailscale ports; keeps data).
