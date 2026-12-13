import {useEffect, useState} from 'react'
import {Link, useNavigate, useSearchParams} from 'react-router-dom'
import {createPost} from '../feed/api'
import {listGroups} from '../groups/api'
import {useProfile} from '../profile/ProfileProvider'
import type {Group} from '../groups/types'
import type {PostItem} from '../feed/types'
import {MediaPicker} from '../components/MediaPicker'
type T = 'text' | 'image' | 'question'
type V = 'everyone' | 'followers' | 'group'
const LABEL: Record<T, string> = {text: 'Post', image: 'Media', question: 'Question'}
export function Create() {
  const me = useProfile().profile!; const nav = useNavigate(); const pre = useSearchParams()[0].get('group')
  const [type, setType] = useState<T>('text'); const [content, setContent] = useState(''); const [vis, setVis] = useState<V>(pre ? 'group' : 'everyone'); const [gid, setGid] = useState(pre ?? ''); const [groups, setGroups] = useState<Group[]>([])
  const [items, setItems] = useState<PostItem[]>([]); const [opts, setOpts] = useState(['', '', '', '']); const [correct, setCorrect] = useState<number | null>(null)
  const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { listGroups(me.id).then(l => setGroups(l.filter(g => g.role))).catch(() => {}) }, [me.id])
  async function submit() {
    setEr(''); const text = content.trim(); const o = opts.map(x => x.trim())
    if (!text) return setEr('Write something first')
    if (type === 'image' && !items.length) return setEr('Add a photo, PDF, video or voice note')
    if (vis === 'group' && !groups.some(g => g.id === gid)) return setEr('Choose a group to post in')
    let idx: number | undefined
    if (type === 'question') {
      if (!o[0] || !o[1]) return setEr('Add at least two options')
      if (correct === null || !o[correct]) return setEr('Mark the correct option')
      idx = o.slice(0, correct + 1).filter(Boolean).length - 1
    }
    setBusy(true)
    try {
      await createPost({uid: me.id, type: type === 'image' ? 'text' : type, content: text, visibility: vis, groupId: vis === 'group' ? gid : undefined, items: type === 'image' ? items : undefined, options: o.filter(Boolean), correct: idx})
      nav(vis === 'group' ? `/groups/${gid}` : '/', {replace: true, state: {posted: true}})
    } catch (e) { setEr(e instanceof Error && /Unsupported|too large|process/.test(e.message) ? e.message : 'Could not post. Check your connection and try again.'); setBusy(false) }
  }
  return <main className="page"><Link to={pre ? `/groups/${pre}` : '/'} className="link">← Cancel</Link><h1>Create</h1>
    <div role="group" aria-label="Sections" className="tabs">{(Object.keys(LABEL) as T[]).map(t => <button key={t} aria-pressed={type === t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>{LABEL[t]}</button>)}</div>
    <label htmlFor="c">{type === 'question' ? 'Question' : 'What did you learn today?'}</label><textarea id="c" className="in ta" maxLength={2000} value={content} onChange={e => setContent(e.target.value)}/>
    {type === 'image' && <MediaPicker items={items} onChange={setItems} onError={setEr}/>}
    {type === 'question' && <fieldset className="field"><legend className="mut small">Options (2 to 4). Pick the correct one.</legend>
      {opts.map((v, i) => <div className="row" key={i}><input type="radio" name="correct" checked={correct === i} onChange={() => setCorrect(i)} aria-label={`Option ${'ABCD'[i]} is correct`}/><input className="in" value={v} maxLength={200} placeholder={`Option ${'ABCD'[i]}${i > 1 ? ' (optional)' : ''}`} aria-label={`Option ${'ABCD'[i]}`} onChange={e => setOpts(l => l.map((x, j) => j === i ? e.target.value : x))}/></div>)}</fieldset>}
    <div className="field"><label htmlFor="v">Visibility</label><select id="v" className="in" value={vis} onChange={e => setVis(e.target.value as V)}><option value="everyone">Everyone</option><option value="followers">Followers</option><option value="group" disabled={!groups.length && !pre}>Group{groups.length || pre ? '' : ' (join one first)'}</option></select></div>
    {vis === 'group' && <div className="field"><label htmlFor="g">Group</label><select id="g" className="in" value={gid} onChange={e => setGid(e.target.value)}><option value="">Choose a group</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></div>}
    {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" onClick={submit} disabled={busy}>{busy ? 'Posting…' : 'Post'}</button></main>
}
