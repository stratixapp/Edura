import {useCallback, useEffect, useState} from 'react'
import {FeedList} from '../components/FeedList'
import {NoteList} from '../components/NoteList'
import {ClassCard} from '../components/ClassCard'
import {fetchPosts} from '../feed/api'
import {listNotes} from '../notes/api'
import {listClasses, Cls} from '../classes/api'
import {useProfile} from '../profile/ProfileProvider'
function SavedClasses({me}: {me: string}) {
  const [cs, setCs] = useState<Cls[] | null>(null); const [fail, setFail] = useState(false)
  const load = useCallback(() => { setFail(false); listClasses(me).then(l => setCs(l.filter(c => c.saved))).catch(() => setFail(true)) }, [me])
  useEffect(() => { load() }, [load])
  if (fail) return <div className="card"><b>Something went wrong.</b><button className="btn o sm" style={{marginTop: 8}} onClick={load}>Try again</button></div>
  if (!cs) return <div className="sk" style={{height: 100}}/>
  return cs.length ? <>{cs.map(c => <ClassCard key={c.id} c={c}/>)}</> : <div className="mt"><b>No saved classes yet.</b>Tap Save on a class to keep it here.</div>
}
export function Saved() {
  const id = useProfile().profile!.id; const [tab, setTab] = useState<'posts' | 'notes' | 'classes'>('posts')
  const pl = useCallback((c?: string) => fetchPosts({tab: 'saved'}, id, c), [id]); const nl = useCallback((c?: string) => listNotes({saved: true}, id, c), [id])
  return <main className="page"><h1>Saved</h1><div className="tabs" role="group" aria-label="Sections">{(['posts', 'notes', 'classes'] as const).map(t => <button key={t} aria-pressed={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
    {tab === 'posts' && <FeedList loader={pl} empty={<div className="mt"><b>No saved posts yet.</b>Tap Save on any post to keep it here.</div>}/>}
    {tab === 'notes' && <NoteList loader={nl} empty={<div className="mt"><b>No saved notes yet.</b>Save notes from the library to find them here.</div>}/>}
    {tab === 'classes' && <SavedClasses me={id}/>}</main>
}
