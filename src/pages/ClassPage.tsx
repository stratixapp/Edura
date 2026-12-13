import {YouTube} from '../components/YouTube'
import {useCallback, useEffect, useRef, useState} from 'react'
import {Link, useParams} from 'react-router-dom'
import {ClassCard} from '../components/ClassCard'
import {NoteCard} from '../components/NoteCard'
import {SubscribeCard} from '../components/SubscribeCard'
import {ClassComments} from '../components/ClassComments'
import {fetchClass, listClasses, enroll, saveProgress, setComplete, toggleClassSave, fetchResourceIds, status, Cls} from '../classes/api'
import {fetchNotesByIds} from '../notes/api'
import {useProfile} from '../profile/ProfileProvider'
import type {Note} from '../notes/types'
function ytId(u: string) {
  try {
    const x = new URL(u); let id: string | null = null
    if (x.hostname === 'youtu.be') id = x.pathname.slice(1).split('/')[0]
    else if (/(^|\.)youtube\.com$/.test(x.hostname)) id = x.pathname === '/watch' ? x.searchParams.get('v') : (x.pathname.match(/^\/(embed|live|shorts)\/([\w-]+)/)?.[2] ?? null)
    return id && /^[\w-]{6,20}$/.test(id) ? id : null
  } catch { return null }
}
export function ClassPage() {
  const {id} = useParams(); const me = useProfile().profile!
  const [c, setC] = useState<Cls | null | undefined>(undefined); const [fail, setFail] = useState(false); const [res, setRes] = useState<Note[] | null>(null); const [rel, setRel] = useState<Cls[]>([]); const [er, setEr] = useState(''); const [note, setNote] = useState('')
  const vref = useRef<HTMLVideoElement>(null); const last = useRef(0)
  const load = useCallback(async () => {
    setFail(false)
    try {
      const x = await fetchClass(id!, me.id); setC(x)
      if (x) { fetchResourceIds(x.id).then(ids => fetchNotesByIds(ids, me.id)).then(setRes).catch(() => setRes([])); listClasses(me.id).then(l => setRel(l.filter(y => y.id !== x.id && y.category === x.category).slice(0, 3))).catch(() => {}) }
    } catch { setFail(true) }
  }, [id, me.id])
  useEffect(() => { setC(undefined); setRes(null); load() }, [load])
  if (fail) return <main className="page"><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p><button className="btn" onClick={load}>Try again</button></main>
  if (c === undefined) return <main className="page"><div className="sk" style={{height: 180}}/></main>
  if (c === null) return <main className="page"><h1>This class is not available.</h1><Link className="btn o" to="/classes">Back to classes</Link></main>
  const st = status(c); const yt = c.video_url ? ytId(c.video_url) : null; const direct = !!c.video_url && /\.(mp4|webm|ogg)(\?.*)?$/i.test(c.video_url)
  async function act(fn: () => Promise<void>) { setEr(''); try { await fn() } catch { setEr('Could not update. Try again.') } }
  const start = () => act(async () => { await enroll(c.id, me.id); setC({...c, enroll: c.enroll ?? {progress_seconds: 0, completed: false}, student_count: c.student_count + (c.enroll ? 0 : 1)}) })
  const complete = () => act(async () => { const done = !c.enroll?.completed; await setComplete(c.id, me.id, done); setC({...c, enroll: {progress_seconds: c.enroll?.progress_seconds ?? 0, completed: done}}) })
  const save = () => act(async () => { await toggleClassSave(c, me.id); setC({...c, saved: !c.saved}) })
  async function share() { try { await navigator.clipboard.writeText(location.href); setNote('Link copied') } catch { setNote(location.href) } setTimeout(() => setNote(''), 2500) }
  function onTime() {
    const v = vref.current; if (!v || Date.now() - last.current < 15000) return; last.current = Date.now()
    saveProgress(c!.id, me.id, v.currentTime).catch(() => {})
  }
  let player
  if (st === 'upcoming') player = <div className="thumb"><div><div>Starts {new Date(c.scheduled_at!).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'})}</div>{c.enroll ? <div style={{marginTop: 8}}>✓ You are enrolled</div> : <button className="btn sm" style={{marginTop: 10}} onClick={start}>Enroll</button>}</div></div>
  else if (!c.video_url) player = <div className="thumb">Video coming soon</div>
  else if (!c.enroll) player = <div className="thumb"><button className="btn sm" onClick={start}>{st === 'live' ? 'Join live class' : 'Start class'}</button></div>
  else if (yt) player = <YouTube id={yt} title={c.title}/>
  else if (direct) player = <video ref={vref} className="player" controls preload="metadata" src={c.video_url!} onLoadedMetadata={e => { const p = c.enroll!.progress_seconds; if (p > 5 && p < e.currentTarget.duration - 5) e.currentTarget.currentTime = p }} onTimeUpdate={onTime} onEnded={() => setComplete(c.id, me.id, true).then(() => setC({...c, enroll: {progress_seconds: c.enroll!.progress_seconds, completed: true}})).catch(() => {})}/>
  else player = <div className="thumb"><a className="btn sm" href={c.video_url} target="_blank" rel="noopener noreferrer">Open class video</a></div>
  return <main className="page"><Link to="/classes" className="link">← Classes</Link>{player}
    <h1 style={{marginTop: 12}}>{c.title}</h1><div className="mut">{c.instructor_name} · {c.duration_min ? `${c.duration_min} min` : 'Duration TBA'} · {c.student_count.toLocaleString()} students · {c.category}</div>
    <div className="row" style={{margin: '12px 0', flexWrap: 'wrap'}}><button className="btn o sm" aria-pressed={c.saved} onClick={save}>{c.saved ? 'Saved' : 'Save'}</button><button className="btn o sm" onClick={share}>Share</button>
      {c.enroll && <button className="btn o sm" aria-pressed={c.enroll.completed} onClick={complete}>{c.enroll.completed ? '✓ Completed (undo)' : 'Mark as complete'}</button>}</div>
    {(er || note) && <div className={er ? 'err' : 'mut small'} role={er ? 'alert' : 'status'}>{er ? '✕ ' + er : note}</div>}
    {c.description && <p>{c.description}</p>}
    <SubscribeCard classId={c.id} creatorId={c.instructor_id} me={me.id}/>
    <h2 className="h2">Resources</h2>{res === null ? <div className="sk" style={{height: 60}}/> : res.length ? res.map(n => <NoteCard key={n.id} n={n} me={me.id} onUpdate={u => setRes(l => l && l.map(x => x.id === u.id ? u : x))} onDelete={nid => setRes(l => l && l.filter(x => x.id !== nid))}/>) : <p className="mut">No resources attached to this class.</p>}
    <ClassComments classId={c.id} instructorId={c.instructor_id}/>
    {rel.length > 0 && <><h2 className="h2">Related classes</h2>{rel.map(r => <ClassCard key={r.id} c={r}/>)}</>}</main>
}
