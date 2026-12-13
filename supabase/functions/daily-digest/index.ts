// Daily email digest of unread notifications for users who switched email notifications on. Called by pg_cron through pg_net.
import { adminClient, requireWebhookSecret } from '../_shared/auth.ts'
import { required } from '../_shared/env.ts'
import { serve } from '../_shared/http.ts'
import { describeNotification, NotifRow, settingFor } from '../push/format.ts'
import { renderDigest } from './render.ts'

Deno.serve(serve('daily-digest', async (req) => {
  requireWebhookSecret(req)
  const key = required('RESEND_API_KEY'), from = required('EMAIL_FROM'), site = required('SITE_URL').replace(/\/$/, '')
  const db = adminClient(), dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const { data: users, error } = await db.from('user_settings').select('*').eq('notify_email', true).limit(500)
  if (error) throw error
  let sent = 0, skipped = 0, failed = 0
  for (const s of users ?? []) {
    const since = s.last_digest_at && s.last_digest_at > dayAgo ? s.last_digest_at : dayAgo
    const { data: rows } = await db.from('notifications').select('*').eq('user_id', s.user_id).is('read_at', null).gt('created_at', since).order('created_at', { ascending: false }).limit(50)
    const wanted = (rows ?? []).filter((n: NotifRow) => s[settingFor(n.kind)] !== false)
    if (!wanted.length) { skipped++; continue }
    const actorIds = [...new Set(wanted.map((n: { actor_id: string | null }) => n.actor_id).filter(Boolean))] as string[]
    const { data: actors } = actorIds.length ? await db.from('profiles').select('id,name,username').in('id', actorIds) : { data: [] }
    const byId = new Map((actors ?? []).map((a: { id: string; name: string; username: string }) => [a.id, a]))
    const { data: auth } = await db.auth.admin.getUserById(s.user_id)
    const { data: me } = await db.from('profiles').select('name').eq('id', s.user_id).maybeSingle()
    if (!auth?.user?.email) { skipped++; continue }
    const mail = renderDigest(me?.name ?? 'there', wanted.map((n: NotifRow & { actor_id: string | null }) => ({ text: describeNotification(n, n.actor_id ? byId.get(n.actor_id) ?? null : null).body })), site)
    const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [auth.user.email], ...mail }) })
    if (res.ok) { sent++; await db.from('user_settings').update({ last_digest_at: new Date().toISOString() }).eq('user_id', s.user_id) } else { failed++; console.error('resend error', res.status) }
  }
  return { sent, skipped, failed }
}))
