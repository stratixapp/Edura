import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {useProfile} from '../profile/ProfileProvider'
import {moderationQueue, moderate, suspendUser, QueueItem} from '../safety/api'
import {ago} from '../lib/time'
export function Moderation() {
  const p = useProfile().profile!; const [q, setQ] = useState<QueueItem[] | null>(null); const [fail, setFail] = useState(false); const [er, setEr] = useState('')
  const load = useCallback(() => { setFail(false); moderationQueue().then(setQ).catch(() => setFail(true)) }, [])
  useEffect(() => { if (p.is_moderator) load() }, [load, p.is_moderator])
  if (!p.is_moderator) return <main className="page"><h1>Moderators only</h1><p className="mut">You do not have access to this page.</p><Link className="btn o" to="/">Back to home</Link></main>
  async function act(i: QueueItem, a: 'dismiss' | 'remove') {
    if (a === 'remove' && !window.confirm('Remove this content for everyone?')) return; setEr('')
    try { await moderate(i.report_id, a); setQ(l => l && l.filter(x => !(x.kind === i.kind && x.target_id === i.target_id))) } catch { setEr('Could not apply that action. Try again.') }
  }
  async function suspend(i: QueueItem) {
    if (!window.confirm(`Suspend @${i.target_username ?? 'this user'} for 7 days? They can still read but cannot post, comment or message.`)) return; setEr('')
    try { await suspendUser(i.target_user_id!, 7, i.reason); setEr('') } catch { setEr('Could not suspend this user (moderators cannot be suspended).') }
  }
  return <main className="page"><Link to="/settings" className="link">← Settings</Link><h1>Moderation queue</h1>{er && <div className="err" role="alert">✕ {er}</div>}
    {fail ? <div className="card"><b>Something went wrong.</b><button className="btn o sm" style={{marginTop: 8}} onClick={load}>Try again</button></div> : !q ? <div className="sk" style={{height: 100}}/> : q.length === 0 ? <div className="mt"><b>No open reports.</b>New reports will appear here.</div>
      : q.map(i => <article className="card" key={i.report_id}><div className="mut small">{i.kind} · {i.reason} · reported by {i.reporter_name ?? 'unknown'} · {ago(i.created_at)}</div>
        <p style={{margin: '8px 0'}}>{i.snippet ?? 'Content is no longer available.'}</p>{i.details && <p className="mut small">“{i.details}”</p>}
        <div className="mut small">Author: {i.target_username ? `@${i.target_username}` : 'unknown'}{i.post_id && <> · <Link to={`/post/${i.post_id}`}>Open post</Link></>}</div>
        <div className="row" style={{marginTop: 10, flexWrap: 'wrap'}}><button className="btn o sm" onClick={() => act(i, 'dismiss')}>Dismiss</button>{i.target_user_id && <button className="btn o sm" onClick={() => suspend(i)}>Suspend author 7 days</button>}{i.kind !== 'user' && <button className="btn d sm" onClick={() => act(i, 'remove')}>Remove content</button>}</div></article>)}</main>
}
