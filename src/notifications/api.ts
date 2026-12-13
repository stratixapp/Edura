import {supabase} from '../lib/supabase'
import {authors} from '../feed/api'
import type {Author} from '../feed/types'
export type Notif = {id: string; kind: string; actor: Author | null; post_id: string | null; group_id: string | null; class_id: string | null; note_id: string | null; meta: Record<string, unknown>; read_at: string | null; created_at: string}
type Raw = Omit<Notif, 'actor'> & {actor_id: string | null}
export async function listNotifications(kinds: string[] | null, cursor?: string): Promise<{items: Notif[]; next: string | null}> {
  let q = supabase.from('notifications').select('*').order('created_at', {ascending: false}).limit(21)
  if (kinds) q = q.in('kind', kinds); if (cursor) q = q.lt('created_at', cursor)
  const {data, error} = await q; if (error) throw error
  const all = data as Raw[]; const rows = all.slice(0, 20); const ids = [...new Set(rows.map(r => r.actor_id).filter((x): x is string => !!x))]
  const a = ids.length ? await authors(ids) : new Map<string, Author>()
  return {items: rows.map(r => ({...r, actor: r.actor_id ? a.get(r.actor_id) ?? null : null})), next: all.length > 20 ? rows[rows.length - 1].created_at : null}
}
export async function unreadNotifCount(): Promise<number> {
  const {count, error} = await supabase.from('notifications').select('*', {count: 'exact', head: true}).is('read_at', null); if (error) throw error; return count ?? 0
}
export async function markAllRead() { const {error} = await supabase.rpc('mark_notifications_read'); if (error) throw error }
