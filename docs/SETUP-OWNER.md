# Your one-time setup checklist

Do these in order. Total time: about 1.5–2 hours. **Never paste passwords, keys or secrets into a chat.** You'll type them into the setup script on your PC.

**Use a Dinasor company email for every account below (Meta, X, Zernio, Anthropic, Tailscale), not a personal one**, so the dashboard can be handed to someone else later.

The only thing to send me: **your Tailscale network name** (step 2). It isn't secret.

---

## 1. Switch accounts to business (10 min)
- **Instagram (@dinasorapp):** Settings → Account type and tools → Switch to professional account → **Business**.
- **TikTok:** Settings → Account → Switch to **Business Account**.
- **Snapchat:** make sure @dinasorapp is a **Public Profile** (Profile → Public Profile → Create, if missing).
- **X:** nothing to change.

## 2. Tailscale on PC and phone (15 min)
1. Install Tailscale on **DESKTOP-8LHBIPG** and on your **phone**, and sign in with the **same account** on both.
2. Open https://login.tailscale.com/admin/dns:
   - Make sure **MagicDNS** is on.
   - Under **HTTPS Certificates**, click **Enable HTTPS**.
3. On the same page, copy your **tailnet name** (looks like `tail1234.ts.net`) and **send it to me**.
4. Funnel permission: the first time setup runs, Tailscale may show a link asking you to allow Funnel. Click it and approve.
5. Company use needs a paid Tailscale plan (Standard). Upgrade later, once the budget is approved.

## 3. Install on the PC (10 min)
- **Node.js 22 LTS** (version 22.13 or newer): https://nodejs.org. Use the default install options.
- **Git for Windows:** https://git-scm.com. Use the default install options.
- Choose your own **4–8 digit PIN** (you'll be the first admin; teammates get their own logins later from Team).

## 4. Instagram: Meta developer app (30 min)
1. Go to https://developers.facebook.com and log in (create a developer account if asked).
2. **My Apps → Create App →** use case **"Manage messaging & content on Instagram"** → name it `Dinasor Dashboard` → Create.
3. In the app, open **Instagram → API setup with Instagram login**.
4. Under **Set up Instagram business login → Business login settings**, add this **OAuth redirect URI** (use your tailnet name from step 2):
   `https://desktop-8lhbipg.<your-tailnet>.ts.net:7443/api/connect/instagram/callback`
5. **App roles → Roles → Instagram Testers → Add** `dinasorapp`.
6. In the Instagram app: Settings → Website permissions → Apps and websites → **Tester invites → Accept**.
7. Note the **Instagram App ID** and **Instagram App Secret** (under API setup). You'll type them into setup on your PC.
   *The app stays in development mode. That's enough for Dinasor's own account, so there's no Meta review.*

## 5. X: developer app (20 min)
1. Go to https://console.x.com and sign in **as @dinasorapp**.
2. Create an **App** → **User authentication settings → Set up**:
   - App permissions: **Read and write and Direct message**
   - Type of App: **Web App**
   - Callback URI: `https://desktop-8lhbipg.<your-tailnet>.ts.net:7443/api/connect/x/callback`
   - Website URL: Dinasor's website or App Store link
3. Note the **OAuth 2.0 Client ID** and **Client Secret**.
4. **Billing:** add a payment card and buy a small amount of credit (X API is pay-per-use). Set a **monthly spend cap** (for example $20).

## 6. Zernio: TikTok + Snapchat (15 min)
1. Sign up at https://zernio.com.
2. **Connect accounts → TikTok** (log in as @dinasorapp) and **Snapchat** (choose the Public Profile).
3. **Settings → API Keys → Create key**, and note it (starts with `sk_`).

## 7. Anthropic API key (10 min, needed for AI replies in the next phase)
1. Go to https://console.anthropic.com → sign up with the company email.
2. **Billing:** add a card, buy $20 of credit, and set a **monthly limit**.
3. **API Keys → Create Key**, and note it.

## 8. Later (not now)
- **Slack reports:** create an incoming webhook for the channel (I'll send the steps when reports are ready).
- **Run the setup script:** I'll send one command once the dashboard is ready. It asks for the PIN and all the keys above, then starts everything.

---
**Checklist to tell me when done:** ☐ business accounts ☐ tailnet name (send it) ☐ Node + Git ☐ Meta app ☐ X app + credit ☐ Zernio + key ☐ Anthropic key
