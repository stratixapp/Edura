import {supabase} from '../lib/supabase'
export type Cls = {
  id: string; title: string; description: string; category: string; instructor_name: string; instructor_id: string | null; duration_min: number
  scheduled_at: string | null; video_url: string | null; student_count: number; created_at: string
  enroll: {progress_seconds: number; completed: boolean} | null; saved: boolean
}
type RawC = Omit<Cls, 'enroll' | 'saved'>
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function status(c: Cls): 'live' | 'upcoming' | 'recorded' {
  if (!c.scheduled_at) return 'recorded'
  const s = new Date(c.scheduled_at).getTime(), e = s + c.duration_min * 60000, n = Date.now()
  return n < s ? 'upcoming' : n < e ? 'live' : 'recorded'
}
async function hydrate(rows: RawC[], me: string): Promise<Cls[]> {
  if (!rows.length) return []
  const ids = rows.map(r => r.id)
  const [e, s] = await Promise.all([supabase.from('class_enrollments').select('class_id,progress_seconds,completed').eq('user_id', me).in('class_id', ids), supabase.from('class_saves').select('class_id').eq('user_id', me).in('class_id', ids)])
  if (e.error || s.error) throw (e.error || s.error)
  const en = new Map((e.data as {class_id: string; progress_seconds: number; completed: boolean}[]).map(x => [x.class_id, {progress_seconds: x.progress_seconds, completed: x.completed}]))
  const sv = new Set((s.data as {class_id: string}[]).map(x => x.class_id))
  return rows.map(r => ({...r, enroll: en.get(r.id) ?? null, saved: sv.has(r.id)}))
}
export async function listClasses(me: string): Promise<Cls[]> {
  const {data, error} = await supabase.from('classes').select('*').order('created_at', {ascending: false}).limit(100); if (error) throw error
  return hydrate(data as RawC[], me)
}
export async function fetchClass(id: string, me: string): Promise<Cls | null> {
  if (!UUID.test(id)) return null
  const {data, error} = await supabase.from('classes').select('*').eq('id', id).maybeSingle(); if (error) throw error
  return data ? (await hydrate([data as RawC], me))[0] : null
}
export async function enroll(id: string, me: string) {
  const {error} = await supabase.from('class_enrollments').insert({class_id: id, user_id: me}); if (error && error.code !== '23505') throw error
}
export async function saveProgress(id: string, me: string, seconds: number) {
  const {error} = await supabase.from('class_enrollments').update({progress_seconds: Math.min(86400, Math.max(0, Math.floor(seconds))), last_watched_at: new Date().toISOString()}).eq('class_id', id).eq('user_id', me); if (error) throw error
}
export async function setComplete(id: string, me: string, done: boolean) {
  const {error} = await supabase.from('class_enrollments').update({completed: done, completed_at: done ? new Date().toISOString() : null, last_watched_at: new Date().toISOString()}).eq('class_id', id).eq('user_id', me); if (error) throw error
}
export async function toggleClassSave(c: Cls, me: string) {
  const t = supabase.from('class_saves'); const {error} = c.saved ? await t.delete().eq('class_id', c.id).eq('user_id', me) : await t.insert({class_id: c.id, user_id: me}); if (error) throw error
}
export async function fetchResourceIds(classId: string): Promise<string[]> {
  const {data, error} = await supabase.from('class_resources').select('note_id').eq('class_id', classId); if (error) throw error
  return (data as {note_id: string}[]).map(x => x.note_id)
}
export async function createClass(a: {me: string; title: string; description: string; category: string; instructor: string; duration: number; scheduled: string | null; video: string | null; resources: string[]}) {
  const {data, error} = await supabase.from('classes').insert({title: a.title, description: a.description, category: a.category, instructor_name: a.instructor, instructor_id: a.me, duration_min: a.duration, scheduled_at: a.scheduled, video_url: a.video}).select('id').single(); if (error) throw error
  const id = (data as {id: string}).id
  if (a.resources.length) { const {error: e2} = await supabase.from('class_resources').insert(a.resources.map(n => ({class_id: id, note_id: n}))); if (e2) throw e2 }
  return id
}
export async function searchClasses(t: string, me: string, n: number): Promise<Cls[]> {
  const {data, error} = await supabase.from('classes').select('*').ilike('title', `%${t}%`).order('student_count', {ascending: false}).limit(n); if (error) throw error
  return hydrate(data as RawC[], me)
}
import type {Author} from '../feed/types'
import {authors} from '../feed/api'
export type ClassComment = {id: string; class_id: string; author_id: string; body: string; created_at: string; author: Author}
export async function fetchClassComments(classId: string): Promise<ClassComment[]> {
  const {data, error} = await supabase.from('class_comments').select('*').eq('class_id', classId).order('created_at', {ascending: true}).limit(200); if (error) throw error
  const rows = data as Omit<ClassComment, 'author'>[]; if (!rows.length) return []
  const a = await authors([...new Set(rows.map(r => r.author_id))]); return rows.filter(r => a.has(r.author_id)).map(r => ({...r, author: a.get(r.author_id)!}))
}
export async function addClassComment(classId: string, me: Author, body: string): Promise<ClassComment> {
  const {data, error} = await supabase.from('class_comments').insert({class_id: classId, author_id: me.id, body}).select().single(); if (error) throw error
  return {...(data as Omit<ClassComment, 'author'>), author: me}
}
export async function deleteClassComment(id: string) { const {error} = await supabase.from('class_comments').delete().eq('id', id); if (error) throw error }
