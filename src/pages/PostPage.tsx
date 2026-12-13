import {useCallback, useEffect, useState} from 'react'
import {Link, useParams} from 'react-router-dom'
import {PostCard} from '../components/PostCard'
import {Avatar} from '../components/ui'
import {SafetyMenu} from '../components/SafetyMenu'
import {fetchPost, fetchComments, addComment, deleteComment} from '../feed/api'
import {ago} from '../lib/time'
import {useProfile} from '../profile/ProfileProvider'
import type {Post, Comment} from '../feed/types'
export function PostPage() {
  const {id} = useParams(); const prof = useProfile().profile!
  const [post, setPost] = useState<Post | null | undefined>(undefined); const [cs, setCs] = useState<Comment[] | null>(null); const [fail, setFail] = useState(false)
  const [body, setBody] = useState(''); const [replyTo, setReplyTo] = useState<string | null>(null); const [reply, setReply] = useState(''); const [open, setOpen] = useState<Record<string, boolean>>({}); const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  const load = useCallback(async () => {
    setFail(false)
    try { const p = await fetchPost(id!, prof.id); setPost(p); if (p) setCs(await fetchComments(id!)) } catch { setFail(true) }
  }, [id, prof.id])
  useEffect(() => { setPost(undefined); setCs(null); load() }, [load])
  const me = {id: prof.id, username: prof.username, name: prof.name, avatar_url: prof.avatar_url}
  async function send(parent: string | null, text: string) {
    const t = text.trim(); if (!t || busy) return; setBusy(true); setEr('')
    try { const c = await addComment(id!, me, t, parent); setCs(l => [...(l ?? []), c]); setPost(p => p && {...p, comment_count: p.comment_count + 1}); if (parent) { setReply(''); setReplyTo(null); setOpen(o => ({...o, [parent]: true})) } else setBody('') }
    catch { setEr('Could not post your comment. Try again.') }
    setBusy(false)
  }
  async function del(c: Comment) {
    if (!window.confirm('Delete this comment?')) return
    try { await deleteComment(c.id); const gone = new Set([c.id, ...(cs ?? []).filter(x => x.parent_id === c.id).map(x => x.id)]); setCs(l => (l ?? []).filter(x => !gone.has(x.id))); setPost(p => p && {...p, comment_count: Math.max(0, p.comment_count - gone.size)}) }
    catch { setEr('Could not delete. Try again.') }
  }
  if (fail) return <main className="page"><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p><button className="btn" onClick={load}>Try again</button></main>
  if (post === undefined) return <main className="page"><div className="sk" style={{height: 120}}/></main>
  if (post === null) return <main className="page"><h1>This content is no longer available.</h1><Link className="btn o" to="/">Back to home</Link></main>
  const tops = (cs ?? []).filter(c => !c.parent_id); const kids = (pid: string) => (cs ?? []).filter(c => c.parent_id === pid)
  const Row = ({c, child}: {c: Comment; child?: boolean}) => <div className={child ? 'cm child' : 'cm'}><div className="row" style={{alignItems: 'flex-start'}}><Avatar name={c.author.name} url={c.author.avatar_url} size={30}/>
    <div style={{flex: 1}}><b>{c.author.name}</b> <span className="mut small">{ago(c.created_at)}</span><div className="body">{c.body}</div>
      <div className="small">{!child && <button className="link" onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}>Reply</button>}{c.author_id === prof.id && <button className="link" onClick={() => del(c)}>Delete</button>}{c.author_id !== prof.id && <SafetyMenu kind="comment" targetId={c.id} user={c.author}/>}</div></div></div></div>
  return <main className="page"><Link to="/" className="link">← Back</Link>
    <PostCard post={post} me={prof.id} onUpdate={setPost} onDelete={() => history.back()}/>
    <h2 className="h2">Comments ({post.comment_count})</h2>
    <div className="row"><input className="in" style={{margin: 0}} value={body} maxLength={1000} placeholder="Add a comment" aria-label="Add a comment" onChange={e => setBody(e.target.value)} onKeyDown={e => e.key === 'Enter' && send(null, body)}/><button className="btn sm" disabled={busy || !body.trim()} onClick={() => send(null, body)}>Post</button></div>
    {er && <div className="err" role="alert">✕ {er}</div>}
    {cs === null ? <div className="sk" style={{height: 60, marginTop: 12}}/> : tops.length === 0 ? <p className="mut">No comments yet. Start the discussion.</p>
      : tops.map(c => { const k = kids(c.id); return <div key={c.id}><Row c={c}/>
        {k.length > 0 && !open[c.id] && <button className="link small" style={{marginLeft: 40}} onClick={() => setOpen(o => ({...o, [c.id]: true}))}>View {k.length} {k.length === 1 ? 'reply' : 'replies'}</button>}
        {open[c.id] && k.map(r => <Row key={r.id} c={r} child/>)}
        {replyTo === c.id && <div className="row child"><input className="in" style={{margin: 0}} autoFocus value={reply} maxLength={1000} placeholder={`Reply to ${c.author.name}`} aria-label="Write a reply" onChange={e => setReply(e.target.value)} onKeyDown={e => e.key === 'Enter' && send(c.id, reply)}/><button className="btn sm" disabled={busy || !reply.trim()} onClick={() => send(c.id, reply)}>Reply</button></div>}</div> })}</main>
}
