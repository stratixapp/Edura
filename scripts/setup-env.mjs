#!/usr/bin/env node
// Creates the .env file for EDURA. Run:  npm run setup      (or: node scripts/setup-env.mjs)
// Non-interactive:  node scripts/setup-env.mjs --url=https://xxxx.supabase.co --key=ANON_KEY [--site=https://your-domain]
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline/promises'
import {fileURLToPath} from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.basename(here) === 'scripts' ? path.resolve(here, '..') : process.cwd() // works from scripts/ or when copied into the project folder
const envPath = path.join(root, '.env')
const args = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')] }))
const clean = s => (s ?? '').trim().replace(/^["']|["']$/g, '')
const red = s => `\x1b[31m${s}\x1b[0m`, green = s => `\x1b[32m${s}\x1b[0m`, bold = s => `\x1b[1m${s}\x1b[0m`

export function checkUrl(u) {
  u = clean(u).replace(/\/+$/, '')
  if (!u) return {error: 'The URL is empty.'}
  if (/supabase\.com\/dashboard/.test(u)) return {error: 'That is the dashboard address. Use the Project URL from Project Settings > API (it looks like https://abcdefgh.supabase.co).'}
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(u)) return {error: 'The URL must start with https:// and contain no path, for example https://abcdefgh.supabase.co'}
  return {value: u}
}
export function checkKey(k) {
  k = clean(k)
  if (!k) return {error: 'The key is empty.'}
  if (/^sb_secret_/.test(k)) return {error: 'That is a SECRET key. Never use it in the app. Use the publishable (anon) key.'}
  if (/^sb_publishable_/.test(k)) return {value: k}
  const parts = k.split('.')
  if (parts.length === 3) {
    try {
      const role = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()).role
      if (role === 'service_role') return {error: 'That is the service_role key, which has full access to your data. Never put it in the app. Use the "anon" public key.'}
      if (role !== 'anon') return {error: `This key has role "${role}", expected "anon".`}
      return {value: k}
    } catch { return {error: 'That does not look like a valid key. Copy the whole anon public key (it is long and starts with eyJ).'} }
  }
  return {error: 'That does not look like a Supabase key. Copy the anon public key from Project Settings > API.'}
}
async function reachable(url, key) {
  try {
    const r = await fetch(`${url}/auth/v1/settings`, {headers: {apikey: key}, signal: AbortSignal.timeout(6000)})
    return r.ok ? 'ok' : r.status === 401 || r.status === 403 ? 'rejected' : 'unknown'
  } catch { return 'offline' }
}
async function ask(rl, q, check, preset) {
  for (;;) {
    const ans = preset ?? await rl.question(q); const r = check(ans)
    if (r.value) return r.value
    console.log(red('  ' + r.error)); if (preset !== undefined) process.exit(1); preset = undefined
  }
}
async function main() {
  console.log(bold('\nEDURA setup: creates your .env file\n'))
  console.log('Open Supabase > your project > Project Settings > API. You need the Project URL and the anon public key.\n')
  const rl = readline.createInterface({input: process.stdin, output: process.stdout})
  if (fs.existsSync(envPath) && args.url === undefined) {
    const a = (await rl.question('A .env file already exists. Replace it? (a backup .env.bak is kept) [y/N] ')).trim().toLowerCase()
    if (a !== 'y') { console.log('Nothing changed.'); rl.close(); return }
  }
  const url = await ask(rl, 'Project URL: ', checkUrl, args.url)
  const key = await ask(rl, 'Anon public key: ', checkKey, args.key)
  let site = clean(args.site ?? await rl.question('Website address [http://localhost:5173]: ')) || 'http://localhost:5173'; site = site.replace(/\/+$/, '')
  rl.close()
  const status = await reachable(url, key)
  if (status === 'rejected') { console.log(red('\nSupabase rejected this key for that project. Check that both come from the same project.')); process.exit(1) }
  if (status === 'offline') console.log('\nCould not reach Supabase to double-check (no internet?). Writing the file anyway.')
  if (status === 'ok') console.log(green('\nConnected to your Supabase project.'))
  if (fs.existsSync(envPath)) fs.copyFileSync(envPath, envPath + '.bak')
  fs.writeFileSync(envPath, `# Created by npm run setup. Public values only. Never put the service_role key here.\nVITE_SUPABASE_URL=${url}\nVITE_SUPABASE_ANON_KEY=${key}\nVITE_SITE_URL=${site}\n`)
  console.log(green('\n.env created.') + '\n\nNext:\n  1. Run the SQL files in supabase/migrations (0001 to 0009) in the Supabase SQL editor, if you have not already.\n  2. Start the app:  npm run dev\n  3. Open http://localhost:5173\n')
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
