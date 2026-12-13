import {useState} from 'react'
import {Link} from 'react-router-dom'
import {joinGroup, leaveGroup} from '../groups/api'
import type {Group} from '../groups/types'
export function GroupRow({g, me, onChange, link = true}: {g: Group; me: string; onChange: (g: Group) => void; link?: boolean}) {
  const [busy, setBusy] = useState(false); const [er, setEr] = useState(''); const joined = !!g.role
  async function toggle() {
    if (busy) return; setEr('')
    if (g.role === 'owner') return setEr('Owners cannot leave their group.')
    if (joined && !window.confirm(`Leave ${g.name}?`)) return
    setBusy(true)
    try {
      if (joined) { await leaveGroup(g.id, me); onChange({...g, role: null, member_count: Math.max(0, g.member_count - 1)}) }
      else { await joinGroup(g.id, me); onChange({...g, role: 'member', member_count: g.member_count + 1}) }
    } catch { setEr('Could not update. Try again.') }
    setBusy(false)
  }
  const title = <><b>{g.name}</b><div className="mut small">{g.category} · {g.member_count.toLocaleString()} {g.member_count === 1 ? 'member' : 'members'}</div></>
  return <div className="card"><div className="row spread"><div style={{flex: 1}}>{link ? <Link to={`/groups/${g.id}`} className="who">{title}</Link> : title}</div>
    <button className={joined ? 'btn o sm' : 'btn sm'} aria-pressed={joined} disabled={busy} onClick={toggle}>{busy ? '…' : joined ? 'Joined' : 'Join'}</button></div>
    {g.description && <p className="mut" style={{margin: '8px 0 0'}}>{g.description}</p>}{er && <div className="err" role="alert">✕ {er}</div>}</div>
}
