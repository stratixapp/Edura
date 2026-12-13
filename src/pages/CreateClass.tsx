import {useEffect, useState} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {Field} from '../components/ui'
import {createClass} from '../classes/api'
import {listNotes} from '../notes/api'
import {INTERESTS} from '../lib/constants'
import {useProfile} from '../profile/ProfileProvider'
import type {Note} from '../notes/types'
export function CreateClass() {
  const me = useProfile().profile!; const nav = useNavigate()
  const [f, setF] = useState({title: '', description: '', category: 'General', instructor: me.name, scheduled: '', duration: '', video: ''}); const [mine, setMine] = useState<Note[]>([]); const [sel, setSel] = useState<string[]>([]); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { if (me.is_instructor) listNotes({mine: true}, me.id).then(p => setMine(p.notes)).catch(() => {}) }, [me.id, me.is_instructor])
  const set = (k: keyof typeof f) => (v: string) => setF(s => ({...s, [k]: v}))
  if (!me.is_instructor) return <main className="page"><Link to="/classes" className="link">← Classes</Link><h1>Instructors only</h1><p className="mut">Only approved instructors can publish classes. Ask an EDURA admin to enable instructor access for your account.</p></main>
  async function submit() {
    setEr(''); const dur = parseInt(f.duration || '0', 10)
    if (f.title.trim().length < 3) return setEr('Title needs at least 3 characters'); if (f.instructor.trim().length < 2) return setEr('Instructor name is required')
    if (f.scheduled && !(dur > 0)) return setEr('Scheduled classes need a duration in minutes')
    if (f.video && !/^https:\/\//.test(f.video.trim())) return setEr('Video link must start with https://')
    setBusy(true)
    try { nav(`/classes/${await createClass({me: me.id, title: f.title.trim(), description: f.description.trim(), category: f.category, instructor: f.instructor.trim(), duration: dur > 0 ? dur : 0, scheduled: f.scheduled ? new Date(f.scheduled).toISOString() : null, video: f.video.trim() || null, resources: sel})}`, {replace: true}) }
    catch { setEr('Could not create the class. Check the details and try again.'); setBusy(false) }
  }
  return <main className="page"><Link to="/classes" className="link">← Cancel</Link><h1>New class</h1>
    <Field label="Title" name="t" value={f.title} maxLength={120} onChange={e => set('title')(e.target.value)}/>
    <div className="field"><label htmlFor="d">Description</label><textarea id="d" className="in ta" maxLength={2000} value={f.description} onChange={e => set('description')(e.target.value)}/></div>
    <div className="field"><label htmlFor="c">Category</label><select id="c" className="in" value={f.category} onChange={e => set('category')(e.target.value)}>{['General', ...INTERESTS].map(c => <option key={c}>{c}</option>)}</select></div>
    <Field label="Instructor name" name="i" value={f.instructor} maxLength={80} onChange={e => set('instructor')(e.target.value)}/>
    <Field label="Schedule (leave empty for an on-demand recording)" name="s" type="datetime-local" value={f.scheduled} onChange={e => set('scheduled')(e.target.value)}/>
    <Field label="Duration (minutes)" name="du" type="number" min={0} max={1440} value={f.duration} onChange={e => set('duration')(e.target.value)}/>
    <Field label="Video link (YouTube or direct .mp4/.webm, https only)" name="v" value={f.video} onChange={e => set('video')(e.target.value)}/>
    {mine.length > 0 && <fieldset className="field"><legend className="mut small">Attach your notes as resources</legend>{mine.map(n => <label key={n.id} className="row" style={{fontWeight: 400}}><input type="checkbox" checked={sel.includes(n.id)} onChange={e => setSel(l => e.target.checked ? [...l, n.id] : l.filter(x => x !== n.id))}/>{n.title}</label>)}</fieldset>}
    {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" onClick={submit} disabled={busy}>{busy ? 'Publishing…' : 'Publish class'}</button></main>
}
