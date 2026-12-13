import {useCallback, useEffect, useState} from 'react'
import {GroupRow} from './GroupRow'
import {listGroups} from '../groups/api'
import type {Group} from '../groups/types'
export function Communities({interests, me}: {interests: string[]; me: string}) {
  const [gs, setGs] = useState<Group[] | null>(null); const [fail, setFail] = useState(false)
  const load = useCallback(() => { setFail(false); listGroups(me).then(setGs).catch(() => setFail(true)) }, [me])
  useEffect(() => { load() }, [load])
  if (fail) return <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" onClick={load}>Try again</button></div>
  if (!gs) return <div className="sk" style={{height: 120, marginTop: 16}}/>
  const rel = (g: Group) => (interests.includes(g.category) ? 1 : 0)
  const list = [...gs].sort((a, b) => rel(b) - rel(a) || b.member_count - a.member_count).slice(0, 6)
  if (!list.length) return <p className="mut">No communities yet. You can create one later from Groups.</p>
  return <div style={{marginTop: 12}}>{list.map(g => <GroupRow key={g.id} g={g} me={me} link={false} onChange={u => setGs(l => l && l.map(x => x.id === u.id ? u : x))}/>)}</div>
}
