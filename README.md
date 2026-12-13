# EDURA

A social network for learning: feed, groups, notes library, classes, chat, voice rooms, notifications. React + TypeScript web app, Supabase backend (Postgres with row-level security, Auth, Storage, Realtime, Edge Functions) and an Android app built with Capacitor.

```
src/                 web app (Vite, React, TypeScript)
supabase/migrations  10 SQL migrations (or paste supabase/all_migrations.sql once)
supabase/functions   Edge Functions: delete-account, push, daily-digest, cleanup, livekit-token (+ Deno tests)
supabase/tests       real-Postgres RLS test suite
android/             Capacitor Android project (targets API 36)
store/               Google Play listing text, data-safety answers, release guide, graphics
public/              privacy.html, terms.html, delete-account.html, assetlinks.json, hosting config
DEPLOY.md            backend + hosting setup and smoke test
store/RELEASE.md     how to build the AAB and publish
```

Quick start: `npm install`, `npm run setup` (asks for your Supabase URL and anon key and writes `.env`), run `supabase/all_migrations.sql` in the Supabase SQL editor, `npm run dev`. Everything else is in `DEPLOY.md` and `store/RELEASE.md`.
Checks: `npm run build`, `npm run test:db`, `npm run check:functions`, `npm run test:functions`.
