import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {GroupRow} from '../components/GroupRow'
import {listGroups} from '../groups/api'
import {useProfile} from '../profile/ProfileProvider'
import type {Group} from '../groups/types'
export function Groups() {
  const me = useProfile().profile!.id; const [gs, setGs] = useState<Group[] | null>(null); const [fail, setFail] = useState(false); const [q, setQ] = useState('')
  const load = useCallback(() => { setFail(false); listGroups(me).then(setGs).catch(() => setFail(true)) }, [me])
  useEffect(() => { load() }, [load])
  const upd = (u: Group) => setGs(l => l && l.map(x => x.id === u.id ? u : x))
  const f = (gs ?? []).filter(g => g.name.toLowerCase().includes(q.trim().toLowerCase()))
  const mine = f.filter(g => g.role); const other = f.filter(g => !g.role)
  return <main className="page"><div className="row spread"><h1 style={{margin: 0}}>Your communities</h1><Link className="btn sm" to="/groups/new">+ New</Link></div>
    <input className="in" placeholder="Search groups" aria-label="Search groups" value={q} onChange={e => setQ(e.target.value)}/>
    {fail ? <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" onClick={load}>Try again</button></div>
      : !gs ? <div className="sk" style={{height: 140}}/> : <>
        <h2 className="h2">My groups</h2>{mine.length ? <div className="cards-grid">{mine.map(g => <GroupRow key={g.id} g={g} me={me} onChange={upd}/>)}</div> : <div className="mt"><b>{q ? 'No matching groups.' : 'You have not joined any groups.'}</b>Join a community to see posts here.</div>}
        <h2 className="h2">Discover groups</h2>{other.length ? <div className="cards-grid">{other.map(g => <GroupRow key={g.id} g={g} me={me} onChange={upd}/>)}</div> : <p className="mut">{q ? 'No matching groups.' : 'You have joined every group. Create a new one.'}</p>}</>}</main>
}
