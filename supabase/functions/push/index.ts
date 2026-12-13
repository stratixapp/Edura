// Called by the database (pg_net) after a notification or message is inserted. Sends FCM push to the recipient's devices.
import { adminClient, requireWebhookSecret } from '../_shared/auth.ts'
import { optional } from '../_shared/env.ts'
import { HttpError, readJson, serve } from '../_shared/http.ts'
import { parseServiceAccount, send, Push } from '../_shared/fcm.ts'
import { describeMessage, describeNotification, NotifRow, settingFor } from './format.ts'

type Db = ReturnType<typeof adminClient>
type Target = { userId: string; push: Push }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(serve('push', async (req) => {
  requireWebhookSecret(req)
  const { type, id } = await readJson<{ type?: string; id?: string }>(req)
  if (!id || !UUID.test(id) || (type !== 'notification' && type !== 'message')) throw new HttpError(400, 'invalid_request')
  const raw = optional('FCM_SERVICE_ACCOUNT')
  if (!raw) return { skipped: 'fcm_not_configured' }
  const sa = parseServiceAccount(raw), db = adminClient()
  const targets = type === 'notification' ? await forNotification(db, id) : await forMessage(db, id)
  if (!targets.length) return { sent: 0 }
  const { data: tokens, error } = await db.from('device_tokens').select('token,user_id').in('user_id', [...new Set(targets.map(t => t.userId))])
  if (error) throw error
  let sent = 0, dropped = 0
  for (const t of tokens ?? []) {
    const target = targets.find(x => x.userId === t.user_id)!
    const r = await send(sa, t.token, target.push)
    if (r === 'ok') sent++
    else if (r === 'invalid_token') { dropped++; await db.from('device_tokens').delete().eq('token', t.token) }
  }
  return { sent, dropped }
}))

async function settings(db: Db, userIds: string[]) {
  const { data, error } = await db.from('user_settings').select('*').in('user_id', userIds)
  if (error) throw error
  return new Map((data ?? []).map((s: Record<string, unknown>) => [s.user_id as string, s]))
}
async function forNotification(db: Db, id: string): Promise<Target[]> {
  const { data: n, error } = await db.from('notifications').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!n) return []
  const s = (await settings(db, [n.user_id])).get(n.user_id)
  if (s && (s.notify_push === false || s[settingFor(n.kind)] === false)) return []
  const actor = n.actor_id ? (await db.from('profiles').select('name,username').eq('id', n.actor_id).maybeSingle()).data : null
  const d = describeNotification(n as NotifRow, actor)
  return [{ userId: n.user_id, push: { title: 'EDURA', body: d.body, data: { path: d.path, tag: `n-${n.kind}` } } }]
}
async function forMessage(db: Db, id: string): Promise<Target[]> {
  const { data: m, error } = await db.from('messages').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  const preview = m ? describeMessage(m) : null
  if (!m || !preview) return []
  const { data: conv } = await db.from('conversations').select('kind,group_id').eq('id', m.conversation_id).single()
  const { data: members } = await db.from('conversation_members').select('user_id').eq('conversation_id', m.conversation_id).neq('user_id', m.sender_id).limit(200)
  let ids = (members ?? []).map((x: { user_id: string }) => x.user_id)
  if (conv?.kind === 'group' && ids.length) {
    const { data: still } = await db.from('group_members').select('user_id').eq('group_id', conv.group_id).in('user_id', ids)
    ids = (still ?? []).map((x: { user_id: string }) => x.user_id)
  }
  if (!ids.length) return []
  const sender = (await db.from('profiles').select('name').eq('id', m.sender_id).maybeSingle()).data
  const groupName = conv?.kind === 'group' ? (await db.from('groups').select('name').eq('id', conv.group_id).maybeSingle()).data?.name : null
  const prefs = await settings(db, ids), out: Target[] = []
  for (const uid of ids) {
    const s = prefs.get(uid)
    if (s && (s.notify_push === false || s.notify_messages === false)) continue
    const { data: blocked } = await db.rpc('is_blocked_between', { a: uid, b: m.sender_id })
    if (blocked) continue
    out.push({ userId: uid, push: { title: groupName ?? sender?.name ?? 'EDURA', body: groupName ? `${sender?.name ?? 'Someone'}: ${preview}` : preview, data: { path: `/chat/${m.conversation_id}`, tag: `m-${m.conversation_id}` } } })
  }
  return out
}
