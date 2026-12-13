# EDURA deployment guide (Supabase + hosting + Edge Functions)

## 1. Supabase database
**Easiest:** open `supabase/all_migrations.sql`, paste it into Supabase > SQL Editor and Run once on a fresh project (it applies everything, 0001 to 0016, as one transaction). Or run the files in `supabase/migrations` in order, or `supabase db push`. Read the `NOTICE` lines at the end of 0008/0009 (pg_cron).
- **Data API grants (important):** since April 2026 new Supabase projects, and from 30 Oct 2026 every project, do not expose public tables to the API unless they are granted explicitly. Migration `0010` does this. Without it the app shows "permission denied" or "Something went wrong" even though the tables exist.
- **Accounts created before the migrations** (for example while testing) get their profile from `0010`'s backfill. If the app says "Something went wrong" right after sign-in, this is usually the cause: run `0010`.
- **If you already ran earlier versions:** run the new/changed ones. `0004` and `0005` originally had an inverted check that blocked all normal posts and notes; `0009` repairs it on existing databases. If your `0008` failed earlier it rolled back; run the fixed file.
- Optional seeds: `supabase/seed_groups.sql`, `supabase/seed_classes.sql`.
- Make people staff: `update public.profiles set is_instructor = true where username = '...';` and `set is_moderator = true`.

## 2. Supabase dashboard settings
- Auth > Providers > Email: confirm email ON. Email template "Confirm signup" must contain `{{ .Token }}`.
- Auth > URL Configuration: Site URL = your website; Redirect URLs include `https://YOUR-DOMAIN/reset`.
- Auth > Multi-factor: TOTP enrolment and verification enabled (needed for two-factor in Settings).
- Auth > SMTP: custom SMTP. Auth > Passwords: min length 8+, leaked-password protection on (Pro). Review rate limits.
- Database > Extensions: enable `pg_cron`, `pg_net`, `pg_trgm`. Database > Vault is used for two secrets below.
- Storage: buckets `avatars`, `post-media` (public) and `notes`, `chat-files`, `certificates` (private) are created by the migrations.
- Realtime: make sure `messages`, `notifications`, `message_reactions` are in the publication (migrations do this).
- Backups/PITR on; run Database > Advisors and fix warnings.

## 3. Edge Functions
Functions live in `supabase/functions/`: `delete-account`, `push`, `daily-digest`, `cleanup`, `livekit-token`. Deploy:
```
supabase link --project-ref YOUR_REF
supabase functions deploy delete-account livekit-token          # called by signed-in users (JWT verified)
supabase functions deploy push daily-digest cleanup --no-verify-jwt   # called by the database with a shared secret
```
Secrets (`supabase secrets set NAME=value`):

| Secret | Used by | Notes |
|---|---|---|
| `WEBHOOK_SECRET` | push, daily-digest, cleanup | long random string; must equal the Vault secret `edura_webhook_secret` |
| `SITE_URL` | digest, CORS | `https://YOUR-DOMAIN` |
| `ALLOWED_ORIGINS` | CORS | optional, comma separated; the website origin plus `https://localhost` (Android app) are allowed by default |
| `FCM_SERVICE_ACCOUNT` | push | the Firebase service-account JSON, pasted as one line |
| `RESEND_API_KEY`, `EMAIL_FROM` | daily-digest | e.g. `EDURA <hello@your-domain>` (domain verified in Resend) |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | livekit-token | from LiveKit Cloud or your own server; `wss://...` |

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically. The service-role key never goes in the app or in `.env`.

Connect the database to the functions (SQL editor, once):
```sql
select vault.create_secret('https://YOUR_REF.supabase.co/functions/v1', 'edura_functions_url');
select vault.create_secret('THE-SAME-VALUE-AS-WEBHOOK_SECRET', 'edura_webhook_secret');
```
Until both exist, `public.trigger_edge()` does nothing and no write is ever blocked. Then check Database > Cron that `edura-class-reminders`, `edura-daily-digest`, `edura-media-cleanup` exist.

## 4. Website hosting (Vercel or Netlify)
Build `npm run build`, output `dist`. Env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`. `vercel.json` or `public/_redirects` + `_headers` give SPA routing, security headers and a CSP (add your LiveKit host to `connect-src` if it is not `*.livekit.cloud`). Serve over HTTPS: microphone and camera need it.

## 5. Quality gates (run before each release)
```
npm run build            # type-check + production build
npm run test:db          # needs local PostgreSQL; applies every migration to a scratch DB (current Supabase grant defaults) and runs 21 RLS/business-rule tests
npm run test:db:classic  # same tests with the older automatic-grant behaviour
npm run check:functions  # Deno type-check of every Edge Function
npm run test:functions   # 17 unit tests (JWT, CORS, FCM, wording, LiveKit token, deletion window, digest)
```

## 6. Smoke test with two real accounts (A and B)
1. Sign up A and B, verify the code, finish onboarding. Turn on two-factor for A, sign out and in.
2. A posts text, photo, question; B answers (key never visible in the network tab). B follows A. Make A private: B must request, A accepts from Notifications.
3. Group: A creates, B joins; group post, note and chat are members-only; B leaves and loses access. Open the voice room on two devices, unmute, hear each other.
4. Notes: upload (progress bar), view, download (count once per user), rate, save. Class: instructor publishes, B enrolls, comments, reminder arrives ~30 min before a scheduled start.
5. Chat: Sent/Delivered/Read, attachments, voice message, reactions, delete. Block A from B: nothing visible or sendable either way.
6. Report a post; moderator removes it; author sees the removed banner; moderator suspends the author: they can read but not post.
7. Push: with the Android app in the background, message from B arrives and opens the chat. Email digest: switch it on for A, run the `daily-digest` function once by hand.
8. Delete a throwaway account: its Storage folders and Auth user are gone.

## 7. Known gaps
Language switching (the app is English only), feed preference and sensitive-content controls (there is no content-flagging system to base them on), iOS build, Hindi/Malayalam translations, live-class chat, ownership transfer for groups, certificate verification.
