# Deploy EDURA to GitHub Pages
URL: https://YOUR-GITHUB-USERNAME.github.io/edura/

## Steps
1. Create a repository named exactly `edura` (public, unless your GitHub plan allows Pages on private repos).
2. Push the CONTENTS of this folder to the `main` branch (package.json at the repository root). Use git or GitHub Desktop so that `.github/` is included and `.env` is skipped.
3. Settings > Pages > Build and deployment > Source: **GitHub Actions**.
4. Settings > Secrets and variables > Actions > **Variables** tab: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (copy from `.env`). Never add the service_role / secret key. Optional: `VITE_SITE_URL`.
5. Actions tab > Deploy to GitHub Pages > Run workflow (or push again). Deployment has succeeded only when both jobs are green.
6. Supabase > Authentication > URL Configuration: Site URL `https://USERNAME.github.io/edura/`, redirect URL `https://USERNAME.github.io/edura/**`.
7. Supabase > Edge Functions secrets: add `https://USERNAME.github.io` to `ALLOWED_ORIGINS`; set `SITE_URL` to `https://USERNAME.github.io/edura`.

## Limits of GitHub Pages
- Deep links load through `404.html`, so the page works but the HTTP status is 404.
- Security headers in `vercel.json` / `_headers` are not applied.
- `.well-known/assetlinks.json` must be at the domain root, so Android App Links do not verify from `/edura/`.
- Android builds use `--base=/` automatically (`npm run android:bundle`).
