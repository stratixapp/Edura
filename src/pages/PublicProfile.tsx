import {useCallback, useEffect, useState} from 'react'
import {Link, Navigate, useNavigate, useParams} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {Avatar} from '../components/ui'
import {SafetyMenu} from '../components/SafetyMenu'
import {blockState, unblockUser} from '../safety/api'
import {Counts} from '../components/Counts'
import {FeedList} from '../components/FeedList'
import {fetchPosts, followState, setFollow, FollowState} from '../feed/api'
import {startDm} from '../messaging/api'
import {shareLink} from '../lib/share'
import {SITE} from '../lib/site'
import {useProfile} from '../profile/ProfileProvider'
import type {Profile} from '../profile/types'
export function PublicProfile() {
  const {username} = useParams(); const me = useProfile().profile!
  const [p, setP] = useState<Profile | null | undefined>(undefined); const [fs, setFs] = useState<FollowState>('none'); const [priv, setPriv] = useState(false); const [busy, setBusy] = useState(false); const [er, setEr] = useState(''); const [tick, setTick] = useState(0); const [fail, setFail] = useState(false)
  useEffect(() => {
    setP(undefined); setFail(false)
    supabase.from('profiles').select('*').eq('username', (username ?? '').toLowerCase()).maybeSingle().then(({data, error}) => { if (error) setFail(true); else setP((data as Profile) ?? null) })
  }, [username])
  useEffect(() => { if (p && p.id !== me.id) { followState(p.id).then(setFs).catch(() => {}); supabase.rpc('is_private', {uid: p.id}).then(({data}) => setPriv(data === true)) } }, [p, me.id])
  const loader = useCallback((c?: string) => fetchPosts({tab: 'user', userId: p!.id}, me.id, c), [p, me.id])
  const nav = useNavigate(); const [dmBusy, setDmBusy] = useState(false); const [bs, setBs] = useState<'none' | 'blocked_by_me' | 'blocked_me'>('none')
  useEffect(() => { if (p && p.id !== me.id) blockState(p.id).then(setBs).catch(() => {}) }, [p, me.id])
  if (fail) return <main className="page"><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p></main>
  if (p === undefined) return <main className="page"><div className="sk" style={{height: 100}}/></main>
  if (p === null) return <main className="page"><h1>This profile is not available.</h1><Link className="btn o" to="/">Back to home</Link></main>
  if (p.id === me.id) return <Navigate to="/profile" replace/>
  if (bs === 'blocked_me') return <main className="page"><h1>This profile is not available.</h1><Link className="btn o" to="/">Back to home</Link></main>
  async function message() { setDmBusy(true); setEr(''); try { nav(`/chat/${await startDm(p!.id)}`) } catch { setEr('Could not start the chat. Try again.'); setDmBusy(false) } }
  async function unblock() { try { await unblockUser(me.id, p!.id); setBs('none') } catch { setEr('Could not unblock. Try again.') } }
  async function toggle() {
    if (busy) return; setBusy(true); setEr('')
    try { setFs(await setFollow(me.id, p!.id, fs === 'none')); setTick(t => t + 1) } catch { setEr('Could not update. Try again.') }
    setBusy(false)
  }
  const locked = priv && fs !== 'following'
  return <main className="page"><Link to="/" className="link">← Home</Link>
    <div className="row" style={{marginTop: 12}}><Avatar name={p.name} url={p.avatar_url} size={76}/><div><h1 style={{margin: 0}}>{p.name}</h1><div className="mut">@{p.username}{p.location ? ` · ${p.location}` : ''}{priv ? ' · Private' : ''}</div></div></div>
    {p.bio && <p>{p.bio}</p>}<Counts userId={p.id} refreshKey={tick}/>
    {bs === 'blocked_by_me' ? <div className="card"><b>You blocked @{p.username}.</b><div style={{marginTop: 8}}><button className="btn o sm" onClick={unblock}>Unblock</button></div></div>
      : <div className="row"><button className={fs === 'none' ? 'btn' : 'btn o'} aria-pressed={fs !== 'none'} onClick={toggle} disabled={busy}>{fs === 'following' ? 'Following' : fs === 'requested' ? 'Requested' : priv ? 'Request to follow' : 'Follow'}</button><button className="btn o" onClick={message} disabled={dmBusy}>{dmBusy ? 'Opening…' : 'Message'}</button><button className="btn o sm" onClick={() => shareLink({title: p.name, url: `${SITE}/u/${p.username}`})}>Share</button><SafetyMenu kind="user" targetId={p.id} user={p}/></div>}{er && <div className="err" role="alert">✕ {er}</div>}
    {p.skills.length > 0 && <><h2 className="h2">Skills</h2>{p.skills.map(s => <span className="chip" key={s}>{s}</span>)}</>}
    <h2 className="h2">Posts</h2>{locked ? <div className="mt"><b>This account is private.</b>{fs === 'requested' ? 'Your follow request is waiting for approval.' : 'Follow this account to see their posts and notes.'}</div> : <FeedList loader={loader} empty={<p className="mut">No posts to show yet.</p>}/>}</main>
}
