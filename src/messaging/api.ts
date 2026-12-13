import {supabase} from '../lib/supabase'
import type {Author} from '../feed/types'
export type Msg = {
  id: string; conversation_id: string; sender_id: string; body: string | null; reply_to: string | null
  attachment_path: string | null; attachment_kind: 'image' | 'file' | 'voice' | 'video' | 'audio' | null; attachment_name: string | null; attachment_size: number | null
  deleted_at: string | null; created_at: string; delivered_at: string | null; read_at: string | null; _state?: 'sending' | 'failed'
}
export type InboxItem = {c_id: string; c_kind: 'dm' | 'group'; c_group_id: string | null; c_group_name: string | null; o_id: string | null; o_username: string | null; o_name: string | null; o_avatar: string | null; c_last_at: string | null; c_preview: string | null; c_unread: number}
export type ChatInfo = {kind: 'dm' | 'group'; group_id: string | null; group_name: string | null; other: Author | null; can_send?: boolean}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MP = 30
export async function inbox(): Promise<InboxItem[]> { const {data, error} = await supabase.rpc('inbox'); if (error) throw error; return data as InboxItem[] }
export async function chatInfo(id: string): Promise<ChatInfo | null> {
  if (!UUID.test(id)) return null
  const {data, error} = await supabase.rpc('chat_info', {p_conv: id}); if (error) throw error; return (data as ChatInfo | null) ?? null
}
export async function startDm(other: string): Promise<string> { const {data, error} = await supabase.rpc('start_dm', {p_other: other}); if (error) throw error; return data as string }
export async function openGroupChat(group: string): Promise<string> { const {data, error} = await supabase.rpc('open_group_chat', {p_group: group}); if (error) throw error; return data as string }
export async function fetchMessages(cid: string, before?: string): Promise<{msgs: Msg[]; more: boolean}> {
  let q = supabase.from('messages').select('*').eq('conversation_id', cid).order('created_at', {ascending: false}).limit(MP + 1)
  if (before) q = q.lt('created_at', before)
  const {data, error} = await q; if (error) throw error
  const all = data as Msg[]; return {msgs: all.slice(0, MP).reverse(), more: all.length > MP}
}
export function merge(old: Msg[], add: Msg[]): Msg[] {
  const m = new Map(old.map(x => [x.id, x])); add.forEach(x => m.set(x.id, {...m.get(x.id), ...x, _state: x._state}))
  return [...m.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
}
export async function sendMessage(m: Msg): Promise<Msg> {
  const {data, error} = await supabase.from('messages').insert({conversation_id: m.conversation_id, sender_id: m.sender_id, body: m.body, reply_to: m.reply_to,
    attachment_path: m.attachment_path, attachment_kind: m.attachment_kind, attachment_name: m.attachment_name, attachment_size: m.attachment_size}).select().single()
  if (error) throw error; return data as Msg
}
export async function deleteMessage(id: string) {
  const {data, error} = await supabase.rpc('delete_message', {p_id: id}); if (error) throw error
  if (data) await supabase.storage.from('chat-files').remove([data as string])
}
export const markRead = async (cid: string) => { const {error} = await supabase.rpc('mark_read', {p_conv: cid}); if (error) throw error }
export const markDelivered = async () => { const {error} = await supabase.rpc('mark_delivered'); if (error) throw error }
export async function uploadChatFile(uid: string, blob: Blob, name: string, mime: string, ext: string): Promise<string> {
  const path = `${uid}/${crypto.randomUUID()}.${ext}`
  const {error} = await supabase.storage.from('chat-files').upload(path, new File([blob], name, {type: mime}), {cacheControl: '3600'}); if (error) throw error
  return path
}
export async function signUrls(paths: string[]): Promise<Record<string, string>> {
  const {data, error} = await supabase.storage.from('chat-files').createSignedUrls(paths, 3600); if (error) throw error
  const o: Record<string, string> = {}; (data ?? []).forEach(d => { if (d.path && d.signedUrl) o[d.path] = d.signedUrl }); return o
}
export type Rx = {message_id: string; user_id: string; kind: string}
export async function fetchReactions(ids: string[]): Promise<Rx[]> {
  if (!ids.length) return []
  const {data, error} = await supabase.from('message_reactions').select('message_id,user_id,kind').in('message_id', ids).limit(2000); if (error) throw error
  return data as Rx[]
}
export async function setReaction(messageId: string, uid: string, kind: string, on: boolean) {
  const t = supabase.from('message_reactions')
  const {error} = on ? await t.insert({message_id: messageId, user_id: uid, kind}) : await t.delete().eq('message_id', messageId).eq('user_id', uid).eq('kind', kind)
  if (error) throw error
}
