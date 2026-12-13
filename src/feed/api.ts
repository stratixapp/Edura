import type {MediaItem, PostItem} from './types'
import {supabase} from '../lib/supabase'
import {resizeWebp} from '../lib/image'
import type {Post, Author, Comment, Page, Source} from './types'
export const PAGE = 10
type Raw = Omit<Post, 'author' | 'helped' | 'saved' | 'answer' | 'group'>
type RawC = Omit<Comment, 'author'>
export const mediaUrl = (path: string) => supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl

export async function authors(ids: string[]): Promise<Map<string, Author>> {
  const {data, error} = await supabase.from('profiles').select('id,username,name,avatar_url').in('id', ids)
  if (error) throw error
  return new Map((data as Author[]).map(a => [a.id, a]))
}
async function hydrate(rows: Raw[], me: string): Promise<Post[]> {
  if (!rows.length) return []
  const ids = rows.map(r => r.id); const qs = rows.filter(r => r.type === 'question').map(r => r.id)
  const gids = [...new Set(rows.map(x => x.group_id).filter((g): g is string => !!g))]
  const [a, r, s, q, g] = await Promise.all([
    authors([...new Set(rows.map(x => x.author_id))]),
    supabase.from('reactions').select('post_id').eq('user_id', me).in('post_id', ids),
    supabase.from('saves').select('post_id').eq('user_id', me).in('post_id', ids),
    qs.length ? supabase.rpc('my_question_results', {ids: qs}) : Promise.resolve({data: [], error: null}),
    gids.length ? supabase.from('groups').select('id,name').in('id', gids) : Promise.resolve({data: [], error: null})])
  if (r.error || s.error || q.error || g.error) throw (r.error || s.error || q.error || g.error)
  const helped = new Set((r.data as {post_id: string}[]).map(x => x.post_id)); const saved = new Set((s.data as {post_id: string}[]).map(x => x.post_id))
  const ans = new Map((q.data as {post_id: string; choice: number; correct: number}[]).map(x => [x.post_id, {choice: x.choice, correct: x.correct}]))
  const gm = new Map((g.data as {id: string; name: string}[]).map(x => [x.id, x]))
  return rows.filter(x => a.has(x.author_id)).map(x => ({...x, author: a.get(x.author_id)!, helped: helped.has(x.id), saved: saved.has(x.id), answer: ans.get(x.id), group: x.group_id ? gm.get(x.group_id) : undefined}))
}
async function mutedIds(me: string): Promise<string[]> {
  const {data, error} = await supabase.from('user_mutes').select('muted_id').eq('muter_id', me).limit(200); if (error) throw error
  return (data as {muted_id: string}[]).map(x => x.muted_id)
}
export async function fetchPosts(src: Source, me: string, cursor?: string): Promise<Page> {
  let rows: Raw[] = []; let next: string | null = null
  if (src.tab === 'saved') {
    let q = supabase.from('saves').select('post_id,created_at').eq('user_id', me).order('created_at', {ascending: false}).limit(PAGE + 1)
    if (cursor) q = q.lt('created_at', cursor)
    const {data, error} = await q; if (error) throw error
    const list = data as {post_id: string; created_at: string}[]; const page = list.slice(0, PAGE)
    if (list.length > PAGE) next = page[page.length - 1].created_at
    if (page.length) {
      const {data: ps, error: e2} = await supabase.from('posts').select('*').in('id', page.map(s => s.post_id)); if (e2) throw e2
      const m = new Map((ps as Raw[]).map(p => [p.id, p])); rows = page.map(s => m.get(s.post_id)).filter((p): p is Raw => !!p)
    }
  } else {
    const muted = src.tab === 'for-you' || src.tab === 'groups' || src.tab === 'group' ? await mutedIds(me) : []
    const build = () => { let q = supabase.from('posts').select('*').order('created_at', {ascending: false}).limit(PAGE + 1); if (cursor) q = q.lt('created_at', cursor); if (muted.length) q = q.not('author_id', 'in', `(${muted.join(',')})`); if (src.tab === 'user') return q.eq('author_id', src.userId); if (src.tab === 'group') return q.eq('group_id', src.groupId); if (src.tab === 'groups') return q.not('group_id', 'is', null); return q }
    const res = src.tab === 'following' ? await supabase.rpc('following_feed', {p_before: cursor ?? new Date(Date.now() + 60000).toISOString(), p_limit: PAGE + 1}) : await build()
    if (res.error) throw res.error
    const all = res.data as unknown as Raw[]; rows = all.slice(0, PAGE)
    if (all.length > PAGE) next = rows[rows.length - 1].created_at
  }
  return {posts: await hydrate(rows, me), next}
}
export async function fetchPost(id: string, me: string): Promise<Post | null> {
  const {data, error} = await supabase.from('posts').select('*').eq('id', id).maybeSingle(); if (error) throw error
  return data ? (await hydrate([data as Raw], me))[0] ?? null : null
}
export async function toggleHelpful(p: Post, me: string) {
  const t = supabase.from('reactions'); const {error} = p.helped ? await t.delete().eq('post_id', p.id).eq('user_id', me) : await t.insert({post_id: p.id, user_id: me}); if (error) throw error
}
export async function toggleSave(p: Post, me: string) {
  const t = supabase.from('saves'); const {error} = p.saved ? await t.delete().eq('post_id', p.id).eq('user_id', me) : await t.insert({post_id: p.id, user_id: me}); if (error) throw error
}
export async function answerQuestion(id: string, choice: number) {
  const {data, error} = await supabase.rpc('answer_question', {p_post: id, p_choice: choice}); if (error) throw error
  return data as {correct: number; choice: number}
}
export async function signPostFiles(paths: string[]): Promise<Record<string, string>> {
  const {data, error} = await supabase.storage.from('post-files').createSignedUrls(paths, 3600); if (error) throw error
  const o: Record<string, string> = {}; (data ?? []).forEach(d => { if (d.path && d.signedUrl) o[d.path] = d.signedUrl }); return o
}
export async function createPost(a: {uid: string; type: Post['type']; content: string; visibility: Post['visibility']; items?: PostItem[]; options?: string[]; correct?: number; groupId?: string}) {
  if (a.type === 'question') {
    const {error} = await supabase.rpc('create_question', {p_content: a.content, p_options: a.options, p_correct: a.correct, p_visibility: a.visibility, p_group: a.groupId ?? null}); if (error) throw error; return
  }
  const media: MediaItem[] = []
  try {
    for (const it of a.items ?? []) {
      const img = it.kind === 'image'; const body: Blob = img ? await resizeWebp(it.file) : it.file
      const path = `${a.uid}/${crypto.randomUUID()}.${img ? 'webp' : it.ext}`
      const {error} = await supabase.storage.from('post-files').upload(path, body, {contentType: img ? 'image/webp' : it.mime, cacheControl: '3600'}); if (error) throw error
      media.push({kind: it.kind, path, name: it.file.name.slice(0, 200), size: body.size})
    }
    const {error} = await supabase.from('posts').insert({author_id: a.uid, type: a.type, content: a.content, media, visibility: a.visibility, group_id: a.groupId ?? null}); if (error) throw error
  } catch (e) { if (media.length) await supabase.storage.from('post-files').remove(media.map(m => m.path)); throw e }
}
export async function editPost(id: string, content: string) {
  const {error} = await supabase.from('posts').update({content, edited_at: new Date().toISOString()}).eq('id', id); if (error) throw error
}
export async function deletePost(p: Post) {
  const {error} = await supabase.from('posts').delete().eq('id', p.id); if (error) throw error
  if (p.media_path) await supabase.storage.from('post-media').remove([p.media_path])
  if (p.media?.length) await supabase.storage.from('post-files').remove(p.media.map(m => m.path))
}
export async function fetchComments(postId: string): Promise<Comment[]> {
  const {data, error} = await supabase.from('comments').select('*').eq('post_id', postId).order('created_at', {ascending: true}).limit(300); if (error) throw error
  const rows = data as RawC[]; if (!rows.length) return []
  const a = await authors([...new Set(rows.map(r => r.author_id))])
  return rows.filter(r => a.has(r.author_id)).map(r => ({...r, author: a.get(r.author_id)!}))
}
export async function addComment(postId: string, me: Author, body: string, parentId: string | null): Promise<Comment> {
  const {data, error} = await supabase.from('comments').insert({post_id: postId, author_id: me.id, parent_id: parentId, body}).select().single(); if (error) throw error
  return {...(data as RawC), author: me}
}
export async function deleteComment(id: string) { const {error} = await supabase.from('comments').delete().eq('id', id); if (error) throw error }
export type FollowState = 'none' | 'following' | 'requested'
export async function followState(other: string): Promise<FollowState> { const {data, error} = await supabase.rpc('follow_state', {p_target: other}); if (error) throw error; return data as FollowState }
/** on=true follows (or sends a request to a private account); on=false unfollows or cancels the request. */
export async function setFollow(me: string, other: string, on: boolean): Promise<FollowState> {
  if (on) { const {data, error} = await supabase.rpc('follow_user', {p_target: other}); if (error) throw error; return data as FollowState }
  const a = await supabase.from('follows').delete().eq('follower_id', me).eq('followee_id', other); if (a.error) throw a.error
  const b = await supabase.from('follow_requests').delete().eq('requester_id', me).eq('target_id', other); if (b.error) throw b.error
  return 'none'
}
export async function searchPosts(t: string, me: string, n: number): Promise<Post[]> {
  const {data, error} = await supabase.from('posts').select('*').ilike('content', `%${t}%`).order('created_at', {ascending: false}).limit(n); if (error) throw error
  return hydrate(data as Raw[], me)
}
