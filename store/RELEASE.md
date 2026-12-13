# Building and publishing EDURA on Google Play

The Android app is the website wrapped with Capacitor 8 (`android/`). It targets **Android API 36**, which Google Play requires for new apps and updates as of late 2026. I could not compile it in the environment this was prepared in (no Android SDK), so do the first build on your machine and run through the checks in section 6.

## 1. One-time setup on your computer
- Node 20+, JDK 21, Android Studio (installs SDK 36 and build tools). Accept licences: `sdkmanager --licenses`.
- `npm ci`
- Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and **`VITE_SITE_URL=https://your-domain`** (needed for password-reset links and sharing).
- Choose your final application id in `capacitor.config.ts` (`com.edura.learning` now). It can never change after the first Play upload. Then run `npx cap sync android` and also update `package_name` in `public/.well-known/assetlinks.json`.
- Set `DEEP_LINK_HOST=your-domain` (no https://) in `android/gradle.properties`.

## 2. Push notifications (Firebase)
1. Create a Firebase project, add an Android app with your application id.
2. Download `google-services.json` into `android/app/`.
3. Project settings > Service accounts > generate a private key (JSON). Store it as the Supabase secret `FCM_SERVICE_ACCOUNT` (see DEPLOY.md).
Without these, the app still works; it just receives no push notifications.

## 3. Create the upload key (once, keep it safe and backed up)
```
keytool -genkeypair -v -keystore edura-upload.jks -alias edura-upload -keyalg RSA -keysize 2048 -validity 10000
cp android/keystore.properties.example android/keystore.properties   # then edit it
```
Never commit the `.jks` or `keystore.properties`. Enrol in **Play App Signing** when you first upload, so Google holds the real signing key and a lost upload key can be reset.

## 4. Build the release bundle
```
npm run android:bundle          # = build web, cap sync, ./gradlew bundleRelease
# result: android/app/build/outputs/bundle/release/app-release.aab
```
For every later upload increase `VERSION_CODE` (and `VERSION_NAME`): `cd android && ./gradlew bundleRelease -PVERSION_CODE=2 -PVERSION_NAME=1.0.1`.

## 5. Play Console, in this order
1. Create app (name, language, free, app). 2. **Testing > Internal testing**: upload the `.aab`, add testers, install from the opt-in link.
3. App content: privacy policy URL, ads (No), app access (reviewer login), content rating, target audience (18+), data safety (`store/DATA_SAFETY.md`), data deletion URL, UGC declarations. 4. Main store listing: `store/LISTING.md` and `store/assets/`.
5. Digital Asset Links: take the SHA-256 fingerprint of the **app signing key** (Play Console > Setup > App signing) and put it in `public/.well-known/assetlinks.json`, redeploy the website.
6. New personal developer accounts must run a **closed test with a minimum number of testers for 14 days** before applying for production. Check the current numbers in Play Console, they have changed before.
7. Promote to Production with a staged rollout (for example 10%).

## 6. First-build verification (do this before uploading)
- App opens, splash shows then login. Sign up, verify the email code, finish onboarding.
- Camera and gallery for avatar; microphone prompt appears for a voice message and for Unmute in a voice room; notification permission prompt appears on Android 13+.
- Send yourself a message from a second account with the app in the background: a push arrives; tapping it opens the chat.
- Android Back button goes back, and exits at the home screen. Rotate the phone; open the app from a `https://your-domain/u/name` link.
- Turn on airplane mode: the offline banner shows. Delete a throwaway account end to end.
- `adb logcat | grep -i chromium` shows no CSP or mixed-content errors.

## 7. Optional hardening later
Enable R8 (`minifyEnabled true`) after testing every screen, add Play Integrity checks, and add certificate pinning for your Supabase domain if your threat model needs it.
