// Issues a LiveKit token for a group's voice room, only if the caller is a member of that group.
import { requireUser } from '../_shared/auth.ts'
import { required } from '../_shared/env.ts'
import { HttpError, readJson, serve } from '../_shared/http.ts'
import { livekitToken } from './claims.ts'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(serve('livekit-token', async (req) => {
  const apiKey = required('LIVEKIT_API_KEY'), apiSecret = required('LIVEKIT_API_SECRET'), url = required('LIVEKIT_URL')
  const { user, client } = await requireUser(req)
  const { group_id } = await readJson<{ group_id?: string }>(req)
  if (!group_id || !UUID.test(group_id)) throw new HttpError(400, 'invalid_group')
  // RLS: the caller can only see their own membership rows through this client
  const { data: member, error } = await client.from('group_members').select('role').eq('group_id', group_id).eq('user_id', user.id).maybeSingle()
  if (error) throw error
  if (!member) throw new HttpError(403, 'not_a_member', 'Join this group to enter its voice room.')
  const [{ data: profile }, { data: suspended }] = await Promise.all([client.from('profiles').select('name').eq('id', user.id).maybeSingle(), client.rpc('is_suspended')])
  const token = await livekitToken({ apiKey, apiSecret, userId: user.id, name: profile?.name ?? 'Member', groupId: group_id, canSpeak: !suspended })
  return { token, url, canSpeak: !suspended }
}))
