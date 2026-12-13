import { signRS256 } from './jwt.ts'
export type ServiceAccount = { project_id: string; client_email: string; private_key: string }
export type Push = { title: string; body: string; data: Record<string, string> }
export function parseServiceAccount(raw: string): ServiceAccount {
  const sa = JSON.parse(raw)
  if (!sa.project_id || !sa.client_email || !sa.private_key) throw new Error('FCM_SERVICE_ACCOUNT is missing project_id, client_email or private_key')
  return sa as ServiceAccount
}
let cached: { token: string; exp: number } | null = null
export async function accessToken(sa: ServiceAccount, f: typeof fetch = fetch, now = () => Math.floor(Date.now() / 1000)): Promise<string> {
  if (cached && cached.exp - 60 > now()) return cached.token
  const iat = now()
  const assertion = await signRS256({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 }, sa.private_key)
  const res = await f('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })
  if (!res.ok) throw new Error(`FCM auth failed (${res.status})`)
  const j = await res.json()
  cached = { token: j.access_token, exp: iat + (j.expires_in ?? 3600) }
  return cached.token
}
export const buildMessage = (token: string, p: Push) => ({
  message: { token, notification: { title: p.title, body: p.body }, data: p.data, android: { priority: 'HIGH', notification: { channel_id: 'edura', tag: p.data.tag } } },
})
export const resetTokenCache = () => { cached = null }
/** Returns 'ok', 'invalid_token' (delete it) or 'error' (try again later). */
export async function send(sa: ServiceAccount, token: string, p: Push, f: typeof fetch = fetch): Promise<'ok' | 'invalid_token' | 'error'> {
  const res = await f(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST', headers: { Authorization: `Bearer ${await accessToken(sa, f)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(buildMessage(token, p)) })
  if (res.ok) return 'ok'
  const body = await res.text()
  return res.status === 404 || /UNREGISTERED|INVALID_ARGUMENT/.test(body) ? 'invalid_token' : 'error'
}
