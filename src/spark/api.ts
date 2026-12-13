import {supabase} from '../lib/supabase'
import {resizeWebp} from '../lib/image'
export type SparkRow = {id: string; author_id: string; kind: 'photo' | 'text'; body: string | null; image_path: string | null; bg: number; created_at: string; expires_at: string}
export type BarItem = {author_id: string; name: string; username: string; avatar_url: string | null; spark_count: number; latest_at: string; unseen: boolean}
export type Viewer = {viewed_at: string; viewer: {id: string; name: string; avatar_url: string | null}}
export const SPARK_BGS = ['linear-gradient(135deg,#5b4ae0,#9d4edd)', 'linear-gradient(135deg,#c2410c,#ea580c)', 'linear-gradient(135deg,#065f46,#059669)', 'linear-gradient(135deg,#075985,#0284c7)',
  'linear-gradient(135deg,#be123c,#ea580c)', 'linear-gradient(135deg,#1f1c2c,#4b5563)', 'linear-gradient(135deg,#0f766e,#0d9488)', 'linear-gradient(135deg,#6d28d9,#a21caf)']
export async function fetchBar(): Promise<BarItem[]> { const {data, error} = await supabase.rpc('sparks_bar'); if (error) throw error; return (data ?? []) as BarItem[] }
export async function fetchSparks(authorId: string): Promise<SparkRow[]> {
  const {data, error} = await supabase.from('sparks').select('*').eq('author_id', authorId).order('created_at', {ascending: true}); if (error) throw error; return (data ?? []) as SparkRow[]
}
export async function signSparkFiles(paths: string[]): Promise<Record<string, string>> {
  const {data, error} = await supabase.storage.from('spark-files').createSignedUrls(paths, 3600); if (error) throw error
  const o: Record<string, string> = {}; (data ?? []).forEach(d => { if (d.path && d.signedUrl) o[d.path] = d.signedUrl }); return o
}
export async function viewSpark(id: string) { await supabase.rpc('view_spark', {p_id: id}) }
export async function fetchViewers(sparkId: string): Promise<Viewer[]> {
  const {data, error} = await supabase.from('spark_views').select('viewed_at, viewer:profiles!viewer_id(id,name,avatar_url)').eq('spark_id', sparkId).order('viewed_at', {ascending: false}); if (error) throw error
  return (data ?? []) as unknown as Viewer[]
}
export async function createSpark(a: {uid: string; kind: 'photo' | 'text'; body: string; bg: number; image?: File}) {
  let path: string | null = null
  try {
    if (a.kind === 'photo') {
      if (!a.image) throw new Error('Choose a photo'); const blob = await resizeWebp(a.image, 1280); path = `${a.uid}/${crypto.randomUUID()}.webp`
      const {error} = await supabase.storage.from('spark-files').upload(path, blob, {contentType: 'image/webp', cacheControl: '3600'}); if (error) throw error
    }
    const {error} = await supabase.from('sparks').insert({author_id: a.uid, kind: a.kind, body: a.body.trim() || null, image_path: path, bg: a.bg}); if (error) throw error
  } catch (e) { if (path) await supabase.storage.from('spark-files').remove([path]); throw e }
}
export async function deleteSpark(s: SparkRow) {
  const {error} = await supabase.from('sparks').delete().eq('id', s.id); if (error) throw error
  if (s.image_path) await supabase.storage.from('spark-files').remove([s.image_path])
}
