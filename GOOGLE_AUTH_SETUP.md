# Google sign-in setup
Sign-in does not work until every step below is done.

1. **Supabase SQL Editor:** run `supabase/migrations/0021_initial_username.sql` (after 0001-0020).
2. **Google Cloud Console** > Google Auth Platform: set app name, support email, Audience = External, then **Publish** the app (in Testing only listed test users can sign in).
3. Clients > Create client > **Web application** (also for Android: the app signs in through the browser).
   - Authorised JavaScript origin: `https://stratixapp.github.io`
   - Authorised redirect URI: `https://ihviicttijirfnuohxni.supabase.co/auth/v1/callback` (use your project's URL; Supabase shows it on the Google provider page)
4. **Supabase** > Authentication > Sign In / Providers > Google: enable, paste Client ID and Client Secret. The secret goes only here, never in the code or GitHub.
5. **Supabase** > Authentication > URL Configuration:
   - Site URL: `https://stratixapp.github.io/Edura/`
   - Redirect URLs: `https://stratixapp.github.io/Edura/`, `https://stratixapp.github.io/Edura/reset`, `com.edura.learning://auth/callback`, and `http://localhost:5173/Edura/` for local work
6. **Email provider:** leave it enabled so existing accounts and the Play reviewer test account can log in. Keep "Confirm email" on; the app no longer offers email signup. No SMTP is needed for Google sign-in (password reset still uses Supabase email).
7. **Android:** the intent filter is in `AndroidManifest.xml`. Run `npm install`, then `npm run android:bundle`.

No new environment variables are needed.

## Test after setup
New Google user (web and phone) reaches onboarding; second login keeps the profile; cancel shows a message; app reopen stays signed in; an existing email user signing in with the same Google email sees the same profile; Delete account > Verify with Google.
