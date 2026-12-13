import {useState} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {Field} from '../components/ui'
import {createGroup} from '../groups/api'
import {INTERESTS} from '../lib/constants'
export function CreateGroup() {
  const nav = useNavigate(); const [name, setName] = useState(''); const [desc, setDesc] = useState(''); const [cat, setCat] = useState('General'); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  async function submit() {
    setEr(''); const n = name.trim(); if (n.length < 3) return setEr('Group name needs at least 3 characters')
    setBusy(true)
    try { nav(`/groups/${await createGroup(n, desc.trim(), cat)}`, {replace: true}) }
    catch (e) { setEr(e instanceof Error && /already exists|up to 5/.test(e.message) ? e.message : 'Could not create the group. Try again.'); setBusy(false) }
  }
  return <main className="page"><Link to="/groups" className="link">← Cancel</Link><h1>New group</h1>
    <Field label="Group name" name="gname" value={name} maxLength={60} onChange={e => setName(e.target.value)}/>
    <div className="field"><label htmlFor="gdesc">Description</label><textarea id="gdesc" className="in ta" maxLength={500} value={desc} onChange={e => setDesc(e.target.value)}/></div>
    <div className="field"><label htmlFor="gcat">Category</label><select id="gcat" className="in" value={cat} onChange={e => setCat(e.target.value)}>{['General', ...INTERESTS].map(c => <option key={c}>{c}</option>)}</select></div>
    {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" onClick={submit} disabled={busy}>{busy ? 'Creating…' : 'Create group'}</button></main>
}
