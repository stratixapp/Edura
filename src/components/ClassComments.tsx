import {useCallback, useEffect, useState} from 'react'
import {Avatar} from './ui'
import {SafetyMenu} from './SafetyMenu'
import {fetchClassComments, addClassComment, deleteClassComment, ClassComment} from '../classes/api'
import {useProfile} from '../profile/ProfileProvider'
import {ago} from '../lib/time'
export function ClassComments({classId, instructorId}: {classId: string; instructorId: string | null}) {
  const me = useProfile().profile!; const [items, setItems] = useState<ClassComment[] | null>(null); const [fail, setFail] = useState(false); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  const load = useCallback(() => { setFail(false); fetchClassComments(classId).then(setItems).catch(() => setFail(true)) }, [classId])
  useEffect(() => { load() }, [load])
  async function send() {
    const t = body.trim(); if (!t || busy) return; setBusy(true); setEr('')
    try { const c = await addClassComment(classId, {id: me.id, username: me.username, name: me.name, avatar_url: me.avatar_url}, t); setItems(l => [...(l ?? []), c]); setBody('') } catch { setEr('Could not post your comment. Try again.') }
    setBusy(false)
  }
  async function del(c: ClassComment) {
    if (!window.confirm('Delete this comment?')) return
    try { await deleteClassComment(c.id); setItems(l => (l ?? []).filter(x => x.id !== c.id)) } catch { setEr('Could not delete. Try again.') }
  }
  return <section aria-label="Comments"><h2 className="h2">Comments{items ? ` (${items.length})` : ''}</h2>
    <div className="row"><input className="in" style={{margin: 0}} value={body} maxLength={1000} placeholder="Ask a question or share a thought" aria-label="Add a comment" onChange={e => setBody(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()}/><button className="btn sm" disabled={busy || !body.trim()} onClick={send}>Post</button></div>
    {er && <div className="err" role="alert">✕ {er}</div>}
    {fail ? <div className="card"><b>Something went wrong.</b><button className="btn o sm" style={{marginTop: 8}} onClick={load}>Try again</button></div> : !items ? <div className="sk" style={{height: 60, marginTop: 12}}/> : items.length === 0 ? <p className="mut">No comments yet. Start the discussion.</p>
      : items.map(c => <div className="cm" key={c.id}><div className="row" style={{alignItems: 'flex-start'}}><Avatar name={c.author.name} url={c.author.avatar_url} size={30}/><div style={{flex: 1}}><b>{c.author.name}</b> <span className="mut small">{ago(c.created_at)}</span><div className="body">{c.body}</div>
        <div className="small">{(c.author_id === me.id || instructorId === me.id) && <button className="link" onClick={() => del(c)}>Delete</button>}{c.author_id !== me.id && <SafetyMenu kind="class_comment" targetId={c.id} user={c.author}/>}</div></div></div></div>)}</section>
}
