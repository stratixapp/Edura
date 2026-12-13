import {useCallback, useEffect, useState} from 'react'
import {Link, useLocation} from 'react-router-dom'
import {NoteList} from '../components/NoteList'
import {listNotes} from '../notes/api'
import {NOTE_CATEGORIES} from '../lib/constants'
import {useProfile} from '../profile/ProfileProvider'
export function Notes() {
  const me = useProfile().profile!.id; const posted = (useLocation().state as {posted?: boolean} | null)?.posted
  const [cat, setCat] = useState(''); const [q, setQ] = useState(''); const [dq, setDq] = useState('')
  useEffect(() => { const t = setTimeout(() => setDq(q), 350); return () => clearTimeout(t) }, [q])
  useEffect(() => { if (posted) window.history.replaceState({}, '') }, [posted])
  const loader = useCallback((c?: string) => listNotes({category: cat || undefined, q: dq}, me, c), [cat, dq, me])
  return <main className="page"><div className="row spread"><h1 style={{margin: 0}}>Notes library</h1><Link className="btn sm" to="/notes/new">+ Upload</Link></div>
    {posted && <div className="card okb" role="status">✓ Note published successfully</div>}
    <input className="in" placeholder="Search notes" aria-label="Search notes" value={q} onChange={e => setQ(e.target.value)}/>
    <div style={{overflowX: 'auto', whiteSpace: 'nowrap'}}><button className={cat === '' ? 'chip on' : 'chip'} aria-pressed={cat === ''} onClick={() => setCat('')}>All</button>{NOTE_CATEGORIES.map(c => <button key={c} className={cat === c ? 'chip on' : 'chip'} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}</div>
    <NoteList loader={loader} empty={<div className="mt"><b>{dq || cat ? 'No notes match your search.' : 'No notes yet.'}</b>Share the first one with the community.<div style={{marginTop: 12}}><Link className="btn sm" to="/notes/new">Upload note</Link></div></div>}/></main>
}
