import {supabase} from '../lib/supabase'
export type Person = {id: string; username: string; name: string; avatar_url: string | null; bio: string | null; shared?: number}
export const clean = (s: string) => s.replace(/[%_\\,()*"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> { const {data, error} = await supabase.rpc(fn, args); if (error) throw error; return data as T }
export const searchPeople = (q: string, n: number) => rpc<Person[]>('search_people', {p_q: q, p_limit: n})
export const suggestedPeople = (n = 6) => rpc<Person[]>('suggested_people', {p_limit: n})
export async function creators(me: string, n = 6): Promise<Person[]> {
  const {data, error} = await supabase.from('profiles').select('id,username,name,avatar_url,bio').eq('is_instructor', true).neq('id', me).limit(n); if (error) throw error; return data as Person[]
}
export async function trendingTopics(): Promise<string[]> { return (await rpc<{topic: string}[]>('trending_topics')).map(x => x.topic) }
export async function followingSet(me: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set()
  const {data, error} = await supabase.from('follows').select('followee_id').eq('follower_id', me).in('followee_id', ids); if (error) throw error
  return new Set((data as {followee_id: string}[]).map(x => x.followee_id))
}
