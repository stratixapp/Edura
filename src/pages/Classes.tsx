import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {ClassCard} from '../components/ClassCard'
import {listClasses, status, Cls} from '../classes/api'
import {useProfile} from '../profile/ProfileProvider'
const TABS = ['Live', 'Upcoming', 'Recorded', 'My classes'] as const
export function Classes() {
  const p = useProfile().profile!; const [tab, setTab] = useState<typeof TABS[number]>('Live'); const [cs, setCs] = useState<Cls[] | null>(null); const [fail, setFail] = useState(false)
  const load = useCallback(() => { setFail(false); listClasses(p.id).then(setCs).catch(() => setFail(true)) }, [p.id])
  useEffect(() => { load() }, [load])
  const list = (cs ?? []).filter(c => tab === 'My classes' ? !!c.enroll : status(c) === tab.toLowerCase())
  const none: Record<typeof TABS[number], string> = {'Live': 'No live classes right now.', 'Upcoming': 'No upcoming classes.', 'Recorded': 'No recorded classes yet.', 'My classes': 'You have not started any classes yet.'}
  return <main className="page"><div className="row spread"><h1 style={{margin: 0}}>Classes</h1>{p.is_instructor && <Link className="btn sm" to="/classes/new">+ New class</Link>}</div>
    <div className="tabs" role="group" aria-label="Sections">{TABS.map(t => <button key={t} aria-pressed={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
    {fail ? <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" onClick={load}>Try again</button></div>
      : !cs ? <div className="sk" style={{height: 140}}/> : list.length ? <div className="cards-grid">{list.map(c => <ClassCard key={c.id} c={c}/>)}</div>
      : <div className="mt"><b>{none[tab]}</b>{tab === 'Live' || tab === 'My classes' ? 'Browse recorded classes to start learning.' : 'Check back soon.'}{tab !== 'Recorded' && <div style={{marginTop: 12}}><button className="btn sm" onClick={() => setTab('Recorded')}>Browse recorded</button></div>}</div>}</main>
}
