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

## 3. Turn on sign-in and encrypted backup (one-time, ~3 minutes)

The app is connected to the Supabase project `acuvzgxyeelzmzysbpbr`, and it's already set up:

- ✅ The encrypted-backup table has been created, with row-level security (`supabase/migrations/001_backups.sql`).
- ✅ `hisaab://**` has been added to **Authentication → URL Configuration → Redirect URLs**, so the sign-in link in the email opens the app.

**Before real users sign up**, add your own email sender under **Authentication → Emails → SMTP Settings**. Resend, Brevo or Amazon SES all have free tiers. Supabase's built-in sender is only for testing: it sends very few emails per hour and may only deliver to your own team's addresses. Custom SMTP also lets you edit the email (for example to add a 6-digit code with `{{ .Token }}`).

Email sign-in (tap the link in the email on the same phone) works now. For **Google / GitHub / Apple**, enable each one under **Authentication → Providers**:
- **Google:** create an OAuth client at console.cloud.google.com.
- **GitHub:** create an OAuth App at github.com → Settings → Developer settings.
- **Apple:** needs a paid Apple Developer account.

Each provider shows you the callback URL to paste. Until a provider is enabled, the app tells users to use email instead.

**How data is protected**
- Transactions are processed on the phone. Android's cloud auto-backup of app data is turned off.
- Backups are encrypted on the phone before upload, with scrypt key derivation and AES-256-GCM, using a passphrase only the user knows. Supabase stores only ciphertext.
- The derived key is kept in the phone's hardware-backed secure storage (Android Keystore / iOS Keychain).
- Row-level security: each signed-in user can read and write only their own encrypted backup row.
- Optional fingerprint / Face ID app lock and a "hide amounts" mode.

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
