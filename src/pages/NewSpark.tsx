import {useEffect, useState} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {Shell} from '../components/ui'
import {useProfile} from '../profile/ProfileProvider'
import {createSpark, SPARK_BGS} from '../spark/api'
export function NewSpark() {
  const me = useProfile().profile!; const nav = useNavigate()
  const [kind, setKind] = useState<'text' | 'photo'>('text'); const [text, setText] = useState(''); const [bg, setBg] = useState(0); const [file, setFile] = useState<File | null>(null); const [prev, setPrev] = useState('')
  const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  useEffect(() => { if (!file) { setPrev(''); return } const u = URL.createObjectURL(file); setPrev(u); return () => URL.revokeObjectURL(u) }, [file])
  async function post() {
    if (kind === 'text' && !text.trim()) return setEr('Write something first'); if (kind === 'photo' && !file) return setEr('Choose a photo')
    setBusy(true); setEr('')
    try { await createSpark({uid: me.id, kind, body: text, bg, image: file ?? undefined}); nav('/', {replace: true}) }
    catch (e) { setEr(e instanceof Error && /Unsupported|too large|process|Choose/.test(e.message) ? e.message : 'Could not post your Spark. Try again.'); setBusy(false) }
  }
  return <Shell title="New Spark" sub="Your followers can see it for 24 hours, then it disappears."><Link to="/" className="link">← Cancel</Link>
    <div className="tabs" role="group" aria-label="Spark type">{(['text', 'photo'] as const).map(k => <button key={k} aria-pressed={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k === 'text' ? 'Text' : 'Photo'}</button>)}</div>
    {kind === 'text' ? <>
      <div className="spk-prev" style={{background: SPARK_BGS[bg]}}><p>{text || 'Your thought for today…'}</p></div>
      <div className="field"><label htmlFor="st">Your message</label><textarea id="st" className="in" rows={3} maxLength={200} value={text} onChange={e => setText(e.target.value)}/><span className="mut small">{text.length}/200</span></div>
      <div role="radiogroup" aria-label="Background" className="row">{SPARK_BGS.map((g, k) => <button key={k} type="button" role="radio" aria-checked={bg === k} aria-label={`Background ${k + 1}`} className={bg === k ? 'sw on' : 'sw'} style={{background: g}} onClick={() => setBg(k)}/>)}</div>
    </> : <>
      <div className="field"><label htmlFor="sf">Photo</label><input id="sf" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)}/></div>
      {prev && <img className="spk-img" src={prev} alt="Preview of your Spark"/>}
      <div className="field"><label htmlFor="sc">Caption (optional)</label><input id="sc" className="in" maxLength={200} value={text} onChange={e => setText(e.target.value)}/></div>
    </>}
    {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" onClick={post} disabled={busy}>{busy ? 'Posting…' : 'Share Spark'}</button></Shell>
}
