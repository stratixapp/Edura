// Weekly job: permanently removes moderator-removed notes and post media after a 30 day grace period.
import { adminClient, requireWebhookSecret } from '../_shared/auth.ts'
import { serve } from '../_shared/http.ts'

Deno.serve(serve('cleanup', async (req) => {
  requireWebhookSecret(req)
  const db = adminClient(), cutoff = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
  let notes = 0, posts = 0
  const { data: oldNotes, error: e1 } = await db.from('notes').select('id,file_path').eq('status', 'removed').lt('moderated_at', cutoff).limit(200)
  if (e1) throw e1
  for (const n of oldNotes ?? []) {
    const { error } = await db.storage.from('notes').remove([n.file_path]); if (error) { console.error('notes remove failed'); continue }
    if (!(await db.from('notes').delete().eq('id', n.id)).error) notes++
  }
  const { data: oldPosts, error: e2 } = await db.from('posts').select('id,media_path,media').eq('status', 'removed').lt('moderated_at', cutoff).limit(200)
  if (e2) throw e2
  for (const p of oldPosts ?? []) {
    if (p.media_path) { const { error } = await db.storage.from('post-media').remove([p.media_path]); if (error) { console.error('post media remove failed'); continue } }
    const files = ((p.media ?? []) as { path: string }[]).map((m) => m.path)
    if (files.length) { const { error } = await db.storage.from('post-files').remove(files); if (error) { console.error('post files remove failed'); continue } }
    if (!(await db.from('posts').delete().eq('id', p.id)).error) posts++
  }
  let sparks = 0
  const { data: oldSparks, error: e3 } = await db.from('sparks').select('id,image_path').lt('expires_at', new Date(Date.now() - 3600 * 1000).toISOString()).limit(200)
  if (e3) throw e3
  for (const s of oldSparks ?? []) {
    if (s.image_path) { const { error } = await db.storage.from('spark-files').remove([s.image_path]); if (error) { console.error('spark file remove failed'); continue } }
    if (!(await db.from('sparks').delete().eq('id', s.id)).error) sparks++
  }
  return { notes, posts, sparks }
}))
