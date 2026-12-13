import {useEffect, useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {Avatar} from './ui'
import {SafetyMenu} from './SafetyMenu'
import {startDm} from '../messaging/api'
import {useProfile} from '../profile/ProfileProvider'
import {fetchSparks, signSparkFiles, viewSpark, deleteSpark, fetchViewers, SparkRow, BarItem, Viewer, SPARK_BGS} from '../spark/api'
const SHOW_MS = 6000
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 60000)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h` }
export function SparkViewer({item, onClose}: {item: BarItem; onClose: () => void}) {
  const me = useProfile().profile!.id, own = item.author_id === me, nav = useNavigate()
  const [rows, setRows] = useState<SparkRow[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({}); const [i, setI] = useState(0)
  const [viewers, setViewers] = useState<Viewer[]>([]); const [showV, setShowV] = useState(false); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { let live = true; (async () => {
    try { const r = await fetchSparks(item.author_id); if (!live) return; if (!r.length) return onClose(); setRows(r)
      const paths = r.filter(x => x.image_path).map(x => x.image_path!); if (paths.length) { const u = await signSparkFiles(paths); if (live) setUrls(u) }
    } catch { if (live) setEr('Could not load this Spark.') } })(); return () => { live = false } }, [item.author_id]) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = rows?.[i]
  const next = () => { if (rows && i < rows.length - 1) setI(i + 1); else onClose() }
  const prev = () => setI(Math.max(0, i - 1))
  useEffect(() => {
    if (!cur) return; if (!own) viewSpark(cur.id).catch(() => {}); else fetchViewers(cur.id).then(setViewers).catch(() => {})
    if (showV) return; const t = setTimeout(next, SHOW_MS); return () => clearTimeout(t)
  }, [cur?.id, showV]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') prev() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) })
  async function reply() { setBusy(true); setEr(''); try { const id = await startDm(item.author_id); onClose(); nav(`/chat/${id}`) } catch { setEr('Could not start the chat. Try again.'); setBusy(false) } }
  async function del() {
    if (!cur || !rows || !window.confirm('Delete this Spark?')) return
    try { await deleteSpark(cur); const left = rows.filter(r => r.id !== cur.id); if (!left.length) return onClose(); setRows(left); setI(Math.min(i, left.length - 1)) } catch { setEr('Could not delete. Try again.') }
  }
  return <div className="spv" role="dialog" aria-modal="true" aria-label={`${own ? 'Your' : item.name + "'s"} Sparks`}>
    <div className="spv-top">
      <div className="spv-bars">{(rows ?? []).map((r, k) => <span key={r.id} className="bar"><span key={k === i ? `r${i}${showV}` : 'x'} className={k < i ? 'fill' : k === i ? 'fill run' : ''} style={k === i && showV ? {animationPlayState: 'paused'} : undefined}/></span>)}</div>
      <div className="row spread"><div className="row"><Avatar name={item.name} url={item.avatar_url} size={34}/><b>{own ? 'Your Spark' : item.name}</b>{cur && <span className="small">{ago(cur.created_at)}</span>}</div>
        <div className="row">{!own && <SafetyMenu kind="user" targetId={item.author_id} user={{id: item.author_id, name: item.name, username: item.username}} onHide={onClose}/>}<button className="x" aria-label="Close" onClick={onClose}>✕</button></div></div>
    </div>
    <div className="spv-card" style={cur?.kind === 'text' ? {background: SPARK_BGS[cur.bg]} : undefined}>
      {!cur ? <p className="spv-text">{er || 'Loading…'}</p> : cur.kind === 'text' ? <p className="spv-text">{cur.body}</p>
        : <>{urls[cur.image_path!] ? <img src={urls[cur.image_path!]} alt="Spark photo"/> : <p className="spv-text">Loading…</p>}{cur.body && <p className="spv-cap">{cur.body}</p>}</>}
      <button className="zone l" aria-label="Previous Spark" onClick={prev}/><button className="zone r" aria-label="Next Spark" onClick={next}/>
    </div>
    {er && cur && <div className="err" role="alert">✕ {er}</div>}
    <div className="spv-foot">{own ? <><button className="btn o" onClick={() => setShowV(v => !v)} aria-expanded={showV}>👁 {viewers.length} {viewers.length === 1 ? 'view' : 'views'}</button><button className="btn o" onClick={del}>Delete</button></>
      : <button className="btn" onClick={reply} disabled={busy}>{busy ? 'Opening…' : `Message ${item.name.split(' ')[0]}`}</button>}</div>
    {own && showV && <div className="spv-views" role="region" aria-label="Who viewed">{viewers.length ? viewers.map(v => <div key={v.viewer.id} className="row"><Avatar name={v.viewer.name} url={v.viewer.avatar_url} size={30}/><span>{v.viewer.name}</span><span className="small">{ago(v.viewed_at)}</span></div>) : <span>No views yet.</span>}</div>}
  </div>
}
