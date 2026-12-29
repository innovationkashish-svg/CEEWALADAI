# Turning on Google, Facebook and TikTok sign-in

Each button appears by itself once its two keys are in Vercel. You can do one now and the others later.
Start with Google: it is the quickest.

Menu names on these sites change now and then, so a label may differ slightly.

**Use these addresses everywhere**

| What they ask for | Paste this |
| --- | --- |
| Redirect / callback URI | `https://ceewaladai.vercel.app/api/social-callback` |
| Website | `https://ceewaladai.vercel.app` |
| Privacy policy | `https://ceewaladai.vercel.app/privacy.txt` |
| Terms of service | `https://ceewaladai.vercel.app/terms.txt` |
| App icon | `design/logo-original.png` (resize to the size they ask for) |

Never put a secret in chat, in GitHub, or in a name that starts with `VITE_`.

## 1. Google

1. Open https://console.cloud.google.com and create a project named "CEE Wala Dai".
2. Open **Google Auth Platform** and fill in the app name and your email. Choose **External** as the audience.
3. Under **Clients**, create a client of type **Web application**. Use this type for the Android app too.
4. Under **Authorized redirect URIs**, paste the callback address above.
5. Under **Audience**, press **Publish app**. While it is in "Testing", only people you list can sign in.
6. Copy the Client ID and Client secret into Vercel as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 2. Facebook

1. Open https://developers.facebook.com/apps and create an app that uses **Facebook Login** to authenticate people.
2. In the Facebook Login settings, paste the callback address under **Valid OAuth Redirect URIs**.
3. In **App settings > Basic**, add the icon, the privacy policy and, for data deletion, the privacy policy address again.
4. Copy the App ID and App secret into Vercel as `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET`.
5. Try it with your own Facebook account. It works for people who have a role in the app.
6. To open it to everyone, get **Advanced Access** for `public_profile` and `email`, then switch the app to **Live**.
   Meta may ask you to verify a business first.

## 3. TikTok

1. Open https://developers.tiktok.com, go to **Manage apps** and create an app. Choose **Web** as the platform.
2. Add the **Login Kit** product and paste the callback address as the redirect URI.
3. TikTok asks you to prove the website is yours. Choose the **URL prefix** option and download its small text file.
   It belongs in this project's `public` folder, then has to be pushed to the live site.
4. To try it first, create a **Sandbox**, add your own TikTok account as a target user, and use the sandbox keys.
5. Submit the app for review. They ask for a short video of the sign-in working; the sandbox is enough to record it.
6. Copy the Client key and Client secret into Vercel as `TIKTOK_CLIENT_KEY` and `TIKTOK_CLIENT_SECRET`.
   After approval, replace the sandbox keys with the real ones.

## 4. Adding the keys in Vercel

1. Open the project in Vercel, then **Settings > Environment Variables**.
2. Add both names for that provider, for the **Production** environment, and press **Save**.
3. Redeploy the site. New keys only work after a redeploy.

To switch a provider off without deleting its keys, set `SOCIAL_PAUSED` there, for example to
`facebook,tiktok`, and redeploy. Its button then says "coming soon". Take the name out to switch it back on.

## Good to know

- TikTok never shares an email address. Those students have no email in the app or in the admin list.
- If a Facebook email already belongs to an account here, the student is asked to sign in the way they did before.
  Google addresses are checked by Google, so they join the existing account.
- The one phone and one browser rule applies to these sign-ins too.
- The Android app needs version 1.0.7 or newer.
