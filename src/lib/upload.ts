import {supabase} from './supabase'
type Kind = 'pdf' | 'doc' | 'docx' | 'ppt' | 'pptx' | 'image'
const T: Record<string, {mime: string; kind: Kind}> = {
  pdf: {mime: 'application/pdf', kind: 'pdf'}, doc: {mime: 'application/msword', kind: 'doc'},
  docx: {mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'docx'},
  ppt: {mime: 'application/vnd.ms-powerpoint', kind: 'ppt'}, pptx: {mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'pptx'},
  jpg: {mime: 'image/jpeg', kind: 'image'}, jpeg: {mime: 'image/jpeg', kind: 'image'}, png: {mime: 'image/png', kind: 'image'}, webp: {mime: 'image/webp', kind: 'image'}}
export function noteFileInfo(f: File) {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? ''; const t = T[ext]
  if (!t) throw new Error('Unsupported file. Use PDF, DOC, DOCX, PPT, PPTX or an image.')
  if (f.size === 0) throw new Error('This file is empty.')
  if (f.size > 20 * 1024 * 1024) throw new Error('File too large. Max 20 MB.')
  return {ext, ...t}
}
const CHAT_MEDIA: Record<string, {mime: string; kind: 'video' | 'audio'}> = {
  mp4: {mime: 'video/mp4', kind: 'video'}, webm: {mime: 'video/webm', kind: 'video'},
  mp3: {mime: 'audio/mpeg', kind: 'audio'}, m4a: {mime: 'audio/mp4', kind: 'audio'}, ogg: {mime: 'audio/ogg', kind: 'audio'}}
/** Chat accepts everything notes accept, plus short MP4/WebM videos and MP3/M4A/OGG audio. */
export function chatFileInfo(f: File) {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? ''; const m = CHAT_MEDIA[ext]
  if (m) { if (f.size === 0) throw new Error('This file is empty.'); return {ext, ...m} }
  try { return noteFileInfo(f) } catch (e) {
    if (e instanceof Error && /Unsupported/.test(e.message)) throw new Error('Unsupported file. Use a photo, PDF, Word, PowerPoint, MP4/WebM video or MP3/M4A/OGG audio.')
    throw e }
}
const POST_T: Record<string, {mime: string; kind: 'image' | 'pdf' | 'audio' | 'video'}> = {
  jpg: {mime: 'image/jpeg', kind: 'image'}, jpeg: {mime: 'image/jpeg', kind: 'image'}, png: {mime: 'image/png', kind: 'image'}, webp: {mime: 'image/webp', kind: 'image'},
  pdf: {mime: 'application/pdf', kind: 'pdf'}, mp4: {mime: 'video/mp4', kind: 'video'}, webm: {mime: 'video/webm', kind: 'video'},
  mp3: {mime: 'audio/mpeg', kind: 'audio'}, m4a: {mime: 'audio/mp4', kind: 'audio'}, ogg: {mime: 'audio/ogg', kind: 'audio'}}
/** Files allowed in a post: photos, one PDF, or one short video / audio clip. 15 MB per file. */
export function postFileInfo(f: File) {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? ''; const t = POST_T[ext]
  if (!t) throw new Error('Unsupported file. Use a photo, PDF, MP4/WebM video or MP3/M4A/OGG audio.')
  if (f.size === 0) throw new Error('This file is empty.')
  if (f.size > 15 * 1024 * 1024) throw new Error('File too large. Max 15 MB.')
  return {ext, ...t}
}
export const fmtSize = (b: number) => b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`
// direct REST upload so we can report real progress (supabase-js does not expose it)
export async function uploadWithProgress(bucket: string, path: string, file: File, mime: string, onProgress: (pct: number) => void): Promise<void> {
  const {data: {session}} = await supabase.auth.getSession(); if (!session) throw new Error('Not signed in')
  await new Promise<void>((res, rej) => {
    const x = new XMLHttpRequest(); x.open('POST', `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${bucket}/${path}`)
    x.setRequestHeader('Authorization', `Bearer ${session.access_token}`); x.setRequestHeader('apikey', import.meta.env.VITE_SUPABASE_ANON_KEY as string)
    x.setRequestHeader('Content-Type', mime); x.setRequestHeader('x-upsert', 'false'); x.setRequestHeader('cache-control', 'max-age=3600')
    x.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)) }
    x.onload = () => x.status >= 200 && x.status < 300 ? res() : rej(new Error('Upload failed'))
    x.onerror = () => rej(new Error('Network error')); x.send(file)
  })
}
export async function uploadCertificate(uid: string, f: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(f.type)) throw new Error('Unsupported file. Use JPG, PNG, WebP or PDF.')
  if (f.size > 5 * 1024 * 1024) throw new Error('File too large. Max 5 MB.')
  const ext = f.type === 'application/pdf' ? 'pdf' : f.type.split('/')[1].replace('jpeg', 'jpg'); const path = `${uid}/${crypto.randomUUID()}.${ext}`
  const {error} = await supabase.storage.from('certificates').upload(path, f, {contentType: f.type}); if (error) throw new Error('Upload failed. Check your connection and try again.')
  return path
}
