import {RemixCredit} from './RemixCredit'
import {Link} from 'react-router-dom'
import {useRef, useState} from 'react'
import {openNote, toggleNoteSave, rateNote, deleteNote} from '../notes/api'
import {fmtSize} from '../lib/upload'
import {SafetyMenu} from './SafetyMenu'
import type {Note} from '../notes/types'
export function NoteCard({n, me, onUpdate, onDelete}: {n: Note; me: string; onUpdate: (n: Note) => void; onDelete: (id: string) => void}) {
  const lock = useRef(false); const [msg, setMsg] = useState(''); const [er, setEr] = useState('')
  async function open(mode: 'view' | 'download') {
    if (lock.current) return; lock.current = true; setEr(''); setMsg(mode === 'download' ? 'Preparing download…' : 'Opening…')
    const w = mode === 'view' ? window.open('about:blank', '_blank') : null; if (w) w.opener = null
    try { await openNote(n, mode, w); setMsg(mode === 'download' ? 'Download started.' : '') } catch { w?.close(); setMsg(''); setEr('Could not open this file. Try again.') }
    if (mode === 'download') setTimeout(() => setMsg(''), 3000)
    lock.current = false
  }
  async function guarded(fn: () => Promise<void>) { if (lock.current) return; lock.current = true; setEr(''); try { await fn() } catch { setEr('Could not update. Try again.') } lock.current = false }
  const save = () => guarded(async () => { const prev = n; onUpdate({...n, saved: !n.saved, save_count: n.save_count + (n.saved ? -1 : 1)}); try { await toggleNoteSave(prev, me) } catch (e) { onUpdate(prev); throw e } })
  const rate = (r: number) => guarded(async () => {
    await rateNote(n, me, r)
    onUpdate({...n, my_rating: r, rating_sum: n.rating_sum - (n.my_rating ?? 0) + r, rating_count: n.rating_count + (n.my_rating ? 0 : 1)})
  })
  const del = () => guarded(async () => { if (!window.confirm('Delete this note? This cannot be undone.')) return; await deleteNote(n); onDelete(n.id) })
  const avg = n.rating_count ? (n.rating_sum / n.rating_count).toFixed(1) : null
  return <article className="card"><div className="row spread" style={{alignItems: 'flex-start'}}><div><b>{n.title}</b><div className="mut small">{n.author.name} · {n.category}{n.subject ? ` · ${n.subject}` : ''}</div></div><span className="chip">{n.file_type === 'image' ? 'Image' : n.file_type.toUpperCase()}</span></div>
    {n.description && <p className="mut" style={{margin: '8px 0'}}>{n.description}</p>}
    {n.tags.length > 0 && <div>{n.tags.map(t => <span className="mut small" key={t}>#{t} </span>)}</div>}
    <div className="mut small">{fmtSize(n.file_size)} · {n.download_count} downloads · {n.save_count} saves · {avg ? `★ ${avg} (${n.rating_count})` : 'No ratings yet'}</div>
    <div className="row" style={{marginTop: 10, flexWrap: 'wrap'}}><button className="btn sm" onClick={() => open('view')}>View</button><button className="btn o sm" onClick={() => open('download')}>Download</button>
      <button className="btn o sm" aria-pressed={n.saved} onClick={save}>{n.saved ? 'Saved' : 'Save'}</button>
      {n.author_id !== me && <select className="in rate" aria-label="Rate this note" value={n.my_rating ?? ''} onChange={e => e.target.value && rate(+e.target.value)}><option value="">Rate</option>{[5, 4, 3, 2, 1].map(r => <option key={r} value={r}>{r} star{r > 1 ? 's' : ''}</option>)}</select>}
      <Link className="link" to={`/notes/new?from=${n.id}`}>Improve</Link>{(n as {parent_id?: string | null}).parent_id && <RemixCredit parent={(n as {parent_id?: string}).parent_id!}/>}{n.author_id === me && <button className="link" onClick={del}>Delete</button>}{n.author_id !== me && <SafetyMenu kind="note" targetId={n.id} user={n.author}/>}</div>
    {msg && <div className="mut small" role="status">{msg}</div>}{er && <div className="err" role="alert">✕ {er}</div>}</article>
}
