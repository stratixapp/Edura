import {supabase} from '../lib/supabase'
import {authors} from '../feed/api'
import {noteFileInfo, uploadWithProgress} from '../lib/upload'
import type {Note, NoteFilter, NotePage} from './types'
const NPAGE = 10
type RawN = Omit<Note, 'author' | 'saved' | 'my_rating'>
async function hydrate(rows: RawN[], me: string): Promise<Note[]> {
  if (!rows.length) return []
  const ids = rows.map(r => r.id)
  const [a, s, r] = await Promise.all([authors([...new Set(rows.map(x => x.author_id))]),
    supabase.from('note_saves').select('note_id').eq('user_id', me).in('note_id', ids),
    supabase.from('note_ratings').select('note_id,rating').eq('user_id', me).in('note_id', ids)])
  if (s.error || r.error) throw (s.error || r.error)
  const saved = new Set((s.data as {note_id: string}[]).map(x => x.note_id)); const mine = new Map((r.data as {note_id: string; rating: number}[]).map(x => [x.note_id, x.rating]))
  return rows.filter(x => a.has(x.author_id)).map(x => ({...x, author: a.get(x.author_id)!, saved: saved.has(x.id), my_rating: mine.get(x.id) ?? null}))
}
export async function listNotes(f: NoteFilter, me: string, cursor?: string): Promise<NotePage> {
  let rows: RawN[] = []; let next: string | null = null
  if (f.saved) {
    let q = supabase.from('note_saves').select('note_id,created_at').eq('user_id', me).order('created_at', {ascending: false}).limit(NPAGE + 1)
    if (cursor) q = q.lt('created_at', cursor)
    const {data, error} = await q; if (error) throw error
    const list = data as {note_id: string; created_at: string}[]; const page = list.slice(0, NPAGE)
    if (list.length > NPAGE) next = page[page.length - 1].created_at
    if (page.length) {
      const {data: ns, error: e2} = await supabase.from('notes').select('*').in('id', page.map(s => s.note_id)); if (e2) throw e2
      const m = new Map((ns as RawN[]).map(n => [n.id, n])); rows = page.map(s => m.get(s.note_id)).filter((n): n is RawN => !!n)
    }
  } else {
    let q = supabase.from('notes').select('*').order('created_at', {ascending: false}).limit(NPAGE + 1)
    if (cursor) q = q.lt('created_at', cursor)
    if (f.category) q = q.eq('category', f.category)
    if (f.groupId) q = q.eq('group_id', f.groupId); else if (f.mine) q = q.eq('author_id', me); else q = q.is('group_id', null)
    const t = f.q?.replace(/[%_\\,()]/g, ' ').trim(); if (t) q = q.ilike('title', `%${t}%`)
    const {data, error} = await q; if (error) throw error
    const all = data as RawN[]; rows = all.slice(0, NPAGE); if (all.length > NPAGE) next = rows[rows.length - 1].created_at
  }
  return {notes: await hydrate(rows, me), next}
}
export async function fetchNotesByIds(ids: string[], me: string): Promise<Note[]> {
  if (!ids.length) return []
  const {data, error} = await supabase.from('notes').select('*').in('id', ids); if (error) throw error
  return hydrate(data as RawN[], me)
}
export async function createNote(a: {uid: string; file: File; title: string; description: string; category: string; subject: string; tags: string[]; groupId?: string; onProgress: (n: number) => void}) {
  const info = noteFileInfo(a.file); const path = `${a.uid}/${crypto.randomUUID()}.${info.ext}`
  await uploadWithProgress('notes', path, a.file, info.mime, a.onProgress)
  const {error} = await supabase.from('notes').insert({author_id: a.uid, title: a.title, description: a.description, category: a.category, subject: a.subject || null, tags: a.tags,
    file_path: path, file_name: a.file.name.slice(0, 200), file_type: info.kind, file_size: a.file.size, visibility: a.groupId ? 'group' : 'everyone', group_id: a.groupId ?? null})
  if (error) { await supabase.storage.from('notes').remove([path]); throw error }
}
export async function openNote(n: Note, mode: 'view' | 'download', w?: Window | null) {
  if (mode === 'download') { const {error} = await supabase.rpc('record_download', {p_note: n.id}); if (error) throw error }
  const {data, error} = await supabase.storage.from('notes').createSignedUrl(n.file_path, 120, mode === 'download' ? {download: n.file_name} : undefined)
  if (error || !data) throw error ?? new Error('No URL')
  if (mode === 'view') { if (w) w.location.href = data.signedUrl; else window.open(data.signedUrl, '_blank', 'noopener') }
  else { const a = document.createElement('a'); a.href = data.signedUrl; a.download = n.file_name; document.body.appendChild(a); a.click(); a.remove() }
}
export async function toggleNoteSave(n: Note, me: string) {
  const t = supabase.from('note_saves'); const {error} = n.saved ? await t.delete().eq('note_id', n.id).eq('user_id', me) : await t.insert({note_id: n.id, user_id: me}); if (error) throw error
}
export async function rateNote(n: Note, me: string, rating: number) {
  const {error} = await supabase.from('note_ratings').upsert({note_id: n.id, user_id: me, rating}, {onConflict: 'note_id,user_id'}); if (error) throw error
}
export async function deleteNote(n: Note) {
  const {error} = await supabase.from('notes').delete().eq('id', n.id); if (error) throw error
  await supabase.storage.from('notes').remove([n.file_path])
}
export async function popularNotes(me: string): Promise<Note[]> {
  const {data, error} = await supabase.from('notes').select('*').is('group_id', null).order('download_count', {ascending: false}).order('created_at', {ascending: false}).limit(3); if (error) throw error
  return hydrate(data as RawN[], me)
}
