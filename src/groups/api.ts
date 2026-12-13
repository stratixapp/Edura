import {supabase} from '../lib/supabase'
import type {Author} from '../feed/types'
import type {Group, Member, Role} from './types'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function listGroups(me: string): Promise<Group[]> {
  const [g, m] = await Promise.all([
    supabase.from('groups').select('*').order('member_count', {ascending: false}).limit(100),
    supabase.from('group_members').select('group_id,role').eq('user_id', me)])
  if (g.error || m.error) throw (g.error || m.error)
  const roles = new Map((m.data as {group_id: string; role: Role}[]).map(x => [x.group_id, x.role]))
  return (g.data as Group[]).map(x => ({...x, role: roles.get(x.id) ?? null}))
}
export async function fetchGroup(id: string, me: string): Promise<Group | null> {
  if (!UUID.test(id)) return null
  const {data, error} = await supabase.from('groups').select('*').eq('id', id).maybeSingle(); if (error) throw error
  if (!data) return null
  const {data: m, error: e2} = await supabase.from('group_members').select('role').eq('group_id', id).eq('user_id', me).maybeSingle(); if (e2) throw e2
  return {...(data as Group), role: (m?.role as Role) ?? null}
}
export async function joinGroup(id: string, me: string) { const {error} = await supabase.from('group_members').insert({group_id: id, user_id: me, role: 'member'}); if (error) throw error }
export async function leaveGroup(id: string, me: string) { const {error} = await supabase.from('group_members').delete().eq('group_id', id).eq('user_id', me); if (error) throw error }
export async function createGroup(name: string, description: string, category: string): Promise<string> {
  const {data, error} = await supabase.rpc('create_group', {p_name: name, p_description: description, p_category: category})
  if (error) {
    if (error.code === '23505') throw new Error('A group with this name already exists.')
    if (/group limit/.test(error.message)) throw new Error('You can create up to 5 groups.')
    throw error
  }
  return data as string
}
export async function updateGroup(id: string, patch: {name: string; description: string; category: string}) {
  const {error} = await supabase.from('groups').update(patch).eq('id', id); if (error) throw error
}
export async function fetchMembers(gid: string): Promise<Member[]> {
  const {data, error} = await supabase.from('group_members').select('user_id,role,joined_at').eq('group_id', gid).order('joined_at', {ascending: true}).limit(200); if (error) throw error
  const rows = data as Omit<Member, 'profile'>[]; if (!rows.length) return []
  const {data: ps, error: e2} = await supabase.from('profiles').select('id,username,name,avatar_url').in('id', rows.map(r => r.user_id)); if (e2) throw e2
  const m = new Map((ps as Author[]).map(a => [a.id, a])); const rank = {owner: 0, admin: 1, member: 2}
  return rows.filter(r => m.has(r.user_id)).map(r => ({...r, profile: m.get(r.user_id)!})).sort((a, b) => rank[a.role] - rank[b.role])
}
export async function removeMember(gid: string, uid: string) { const {error} = await supabase.from('group_members').delete().eq('group_id', gid).eq('user_id', uid); if (error) throw error }
export async function setRole(gid: string, uid: string, role: 'admin' | 'member') { const {error} = await supabase.rpc('set_member_role', {p_group: gid, p_user: uid, p_role: role}); if (error) throw error }
export async function searchGroups(t: string, me: string, n: number): Promise<Group[]> {
  const {data, error} = await supabase.from('groups').select('*').ilike('name', `%${t}%`).order('member_count', {ascending: false}).limit(n); if (error) throw error
  const rows = data as Group[]; if (!rows.length) return []
  const {data: m, error: e2} = await supabase.from('group_members').select('group_id,role').eq('user_id', me).in('group_id', rows.map(r => r.id)); if (e2) throw e2
  const roles = new Map((m as {group_id: string; role: Role}[]).map(x => [x.group_id, x.role])); return rows.map(r => ({...r, role: roles.get(r.id) ?? null}))
}
