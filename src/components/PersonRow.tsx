import {useState} from 'react'
import {Link} from 'react-router-dom'
import {Avatar} from './ui'
import {setFollow, FollowState} from '../feed/api'
import type {Person} from '../discover/api'
export function PersonRow({p, me, following}: {p: Person; me: string; following: boolean}) {
  const [st, setSt] = useState<FollowState>(following ? 'following' : 'none'); const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  async function toggle() {
    if (busy) return; setBusy(true); setEr('')
    try { setSt(await setFollow(me, p.id, st === 'none')) } catch { setEr('Could not update. Try again.') }
    setBusy(false)
  }
  return <div className="card"><div className="row"><Link to={`/u/${p.username}`} aria-label={`${p.name}'s profile`}><Avatar name={p.name} url={p.avatar_url}/></Link>
    <div style={{flex: 1, minWidth: 0}}><Link to={`/u/${p.username}`} className="who"><b>{p.name}</b></Link><div className="mut small trunc">@{p.username}{p.shared ? ` · ${p.shared} shared ${p.shared === 1 ? 'interest' : 'interests'}` : ''}</div></div>
    <button className={st === 'none' ? 'btn sm' : 'btn o sm'} aria-pressed={st !== 'none'} onClick={toggle} disabled={busy}>{st === 'following' ? 'Following' : st === 'requested' ? 'Requested' : 'Follow'}</button></div>
    {p.bio && <p className="mut small" style={{margin: '6px 0 0'}}>{p.bio}</p>}{er && <div className="err" role="alert">✕ {er}</div>}</div>
}
