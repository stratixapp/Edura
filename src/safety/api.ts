import {supabase} from '../lib/supabase'
import {authors} from '../feed/api'
import type {Author} from '../feed/types'
export const REPORT_REASONS = ['Spam', 'Harassment', 'Hate', 'Misinformation', 'Copyright', 'Inappropriate content', 'Other'] as const
export type Target = 'post' | 'comment' | 'user' | 'note' | 'message' | 'class_comment'
export async function reportContent(kind: Target, id: string, reason: string, details: string) {
  const {error} = await supabase.rpc('report_content', {p_kind: kind, p_target: id, p_reason: reason, p_details: details || null})
  if (error) { if (/report limit/.test(error.message)) throw new Error('You have reached the daily report limit.'); throw error }
}
export async function blockUser(id: string) { const {error} = await supabase.rpc('block_user', {p_user: id}); if (error) throw error }
export async function unblockUser(me: string, id: string) { const {error} = await supabase.from('user_blocks').delete().eq('blocker_id', me).eq('blocked_id', id); if (error) throw error }
export async function blockState(id: string): Promise<'none' | 'blocked_by_me' | 'blocked_me'> { const {data, error} = await supabase.rpc('block_state', {p_other: id}); if (error) throw error; return data as 'none' }
export async function muteUser(me: string, id: string) { const {error} = await supabase.from('user_mutes').insert({muter_id: me, muted_id: id}); if (error && error.code !== '23505') throw error }
export async function unmuteUser(me: string, id: string) { const {error} = await supabase.from('user_mutes').delete().eq('muter_id', me).eq('muted_id', id); if (error) throw error }
export async function hidePost(me: string, id: string) { const {error} = await supabase.from('post_hides').insert({user_id: me, post_id: id}); if (error && error.code !== '23505') throw error }
export async function unhidePost(me: string, id: string) { const {error} = await supabase.from('post_hides').delete().eq('user_id', me).eq('post_id', id); if (error) throw error }
async function people(table: 'user_blocks' | 'user_mutes', mine: string, other: string, me: string): Promise<Author[]> {
  const {data, error} = await supabase.from(table).select(other).eq(mine, me).order('created_at', {ascending: false}).limit(200); if (error) throw error
  const ids = (data as unknown as Record<string, string>[]).map(r => r[other]); if (!ids.length) return []
  const a = await authors(ids); return ids.map(i => a.get(i)).filter((x): x is Author => !!x)
}
export const listBlocked = (me: string) => people('user_blocks', 'blocker_id', 'blocked_id', me)
export const listMuted = (me: string) => people('user_mutes', 'muter_id', 'muted_id', me)
type Who = 'everyone' | 'followers' | 'nobody'
export type Settings = {who_can_message: Who; who_can_comment: Who; private_account: boolean; notify_activity: boolean; notify_mentions: boolean; notify_groups: boolean; notify_classes: boolean; notify_messages: boolean; notify_push: boolean; notify_email: boolean}
export const DEFAULTS: Settings = {who_can_message: 'everyone', who_can_comment: 'everyone', private_account: false, notify_activity: true, notify_mentions: true, notify_groups: true, notify_classes: true, notify_messages: true, notify_push: true, notify_email: false}
export async function getSettings(me: string): Promise<Settings> {
  const {data, error} = await supabase.from('user_settings').select('*').eq('user_id', me).maybeSingle(); if (error) throw error
  const d = (data ?? {}) as Record<string, unknown>  // only known keys, so saving never overwrites server-managed columns
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, d[k] ?? v])) as Settings
}
export async function saveSettings(me: string, s: Settings) { const {error} = await supabase.from('user_settings').upsert({user_id: me, ...s, updated_at: new Date().toISOString()}, {onConflict: 'user_id'}); if (error) throw error }
export async function changePassword(email: string, current: string, next: string) {
  const {error: e1} = await supabase.auth.signInWithPassword({email, password: current}); if (e1) throw new Error('Current password is incorrect.')
  const {error} = await supabase.auth.updateUser({password: next}); if (error) throw error
}
export async function changeEmail(email: string) { const {error} = await supabase.auth.updateUser({email}); if (error) throw error }
export async function signOutOthers() { const {error} = await supabase.auth.signOut({scope: 'others'}); if (error) throw error }
/** Runs the delete-account Edge Function: it removes the user's files, then the Auth user (everything else cascades). */
export async function deleteAccount(reason: string) {
  const {error} = await supabase.functions.invoke('delete-account', {body: {confirm: 'DELETE', reason}})
  if (!error) return
  let code = 'unknown'; try { code = (await (error as {context?: Response}).context?.json())?.error?.code ?? code } catch { /* network error: no body */ }
  throw new Error(code)
}
export async function mySuspension(me: string): Promise<{until: string; reason: string | null} | null> {
  const {data, error} = await supabase.from('user_suspensions').select('until,reason').eq('user_id', me).gt('until', new Date().toISOString()).maybeSingle(); if (error) throw error; return data
}
export async function suspendUser(id: string, days: number, reason: string) { const {error} = await supabase.rpc('suspend_user', {p_user: id, p_days: days, p_reason: reason || null}); if (error) throw error }
export async function respondFollowRequest(requester: string, accept: boolean) { const {error} = await supabase.rpc('respond_follow_request', {p_requester: requester, p_accept: accept}); if (error) throw error }
export type QueueItem = {report_id: string; kind: Target; target_id: string; post_id: string | null; reason: string; details: string | null; created_at: string; reporter_name: string | null; target_user_id: string | null; target_username: string | null; snippet: string | null}
export async function moderationQueue(): Promise<QueueItem[]> { const {data, error} = await supabase.rpc('moderation_queue'); if (error) throw error; return data as QueueItem[] }
export async function moderate(id: string, action: 'dismiss' | 'remove') { const {error} = await supabase.rpc('moderate', {p_report: id, p_action: action}); if (error) throw error }
