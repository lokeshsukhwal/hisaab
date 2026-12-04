# Hisaab — getting it on your phone

You need a computer with **Node.js 22** and a free **Expo** account (expo.dev). You don't need Android Studio.

## 1. Unzip and install

```bash
cd hisaab
npm install
npm test          # expect: 35 pass, 0 fail
```

## 2. Install on your Android phone (about 15 minutes, free)

**Option A: Expo cloud build (easiest)**

```bash
npm install -g eas-cli
eas login                                    # your free expo.dev account
eas init                                     # links the project (answer Yes)
eas build -p android --profile preview       # builds an installable APK in the cloud
```

When it finishes, EAS prints a link and a QR code. Open it on your phone, download the APK and install it. If Android asks, allow "Install unknown apps".

**Option B: GitHub Actions (no Expo account)**

1. Push this folder to a GitHub repo.
2. Open the **Actions** tab, choose **Android APK**, then **Run workflow**.
3. After about 20 minutes, download `hisaab-apk` from the run's **Artifacts** and install it.

> This APK is for testing (signed with a debug key). For the Play Store use `eas build -p android --profile production` (step 5).

### First run on the phone
1. Tap **Continue without an account** (or sign in, once step 3 is done).
2. Enter your name and pick "I am a…". Then on **Switch on autopilot**:
   - **Bank SMS → Allow.** Hisaab reads the last 12 months right away.
   - **UPI app alerts → Turn on.** Android opens the "Notification access" screen; switch Hisaab on. Now Google Pay, PhonePe and Paytm payments are captured, with real shop names.
   - **Smart alerts → Allow.**
3. Make a ₹1 UPI payment to a friend. It should appear in seconds.

Background sync runs about every 15 minutes, even when the app is closed. Pull down on Home to sync immediately.

## 3. Turn on Google / GitHub / Apple sign-in and cloud backup (optional, free)

Login needs a small backend. Hisaab uses **Supabase**, which is open-source and has a free tier.

1. Create a project at supabase.com.
2. Open **SQL Editor**, paste `supabase/migrations/001_backups.sql` and click **Run**. This creates a backup table that only its owner can read.
3. Under **Authentication → URL Configuration → Redirect URLs**, add `hisaab://auth-callback`.
4. Under **Authentication → Providers**, enable:
   - **Google:** create an OAuth client at console.cloud.google.com (type "Web application", redirect URI = the callback URL Supabase shows you). Paste the client ID and secret into Supabase.
   - **GitHub:** go to github.com → Settings → Developer settings → OAuth Apps → New, with the callback URL Supabase shows you. Paste the ID and secret.
   - **Apple:** needs a paid Apple Developer account. Follow Supabase's "Login with Apple" guide.
5. Copy `.env.example` to `.env` and fill in the **Project URL** and **anon public key** (Settings → API).
   - For EAS builds, also add both as project environment variables: run `eas env:create` (it asks for the name, value and environment), or use expo.dev → your project → Environment variables.
   - For GitHub Actions, add both values as repository secrets.
6. Rebuild (step 2). The sign-in buttons now work. Your data backs up automatically a few seconds after each change, and restores when you sign in on a new phone.

## 4. Cloud AI answers (optional)

Questions like "how much on food last month?" are answered **on the phone**, with no internet. Open-ended questions such as "should I…", "plan…" or "why…" can go to Claude through a Supabase Edge Function. It only receives monthly totals, never your SMS.

```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
supabase functions deploy ask-hisaab
```

## 5. iPhone

- iOS apps can only be installed through Apple, so you need an **Apple Developer account ($99/year)**. Then: `eas build -p ios --profile preview` and install via the link (register your device when EAS asks).
- Apple doesn't let any app read SMS. In the app, open **Me → Bank SMS via Shortcuts** for the 3-minute automation that forwards bank SMS to Hisaab.

## 6. Publishing (when you're happy)

- **Play Store:** `eas build -p android --profile production`, then `eas submit -p android`.
  - In Play Console → App content → **Sensitive permissions**, declare SMS use as **"SMS-based money management"**. Add a privacy policy URL. Declare notification-listener use in the Data safety form.
- **App Store:** `eas build -p ios --profile production`, then `eas submit -p ios`. The app already offers Sign in with Apple, which meets Apple's rule for apps that offer Google/GitHub login.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Needs app build" on the setup screen | You're in Expo Go or the web preview. Install the APK from step 2. |
| No SMS imported | Settings → Apps → Hisaab → Permissions → SMS → Allow, then Me → Bank SMS → Allow. |
| UPI alerts not captured | Settings → Notifications → Device & app notifications (or "Notification access") → Hisaab → On. Some phones (Xiaomi, Oppo, Vivo) also need Battery → No restrictions for Hisaab. |
| A bank SMS parses wrong | Add it to `tests/parser.test.ts`, run `npm test`, fix `src/engine/parser.ts`. |
| Sign-in says "not configured" | Step 3: the `.env` values are missing from the build. |
