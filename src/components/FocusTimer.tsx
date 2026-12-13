import {useEffect, useState} from 'react'
import {logStudy} from '../study/api'
import {supabase} from '../lib/supabase'
import {useProfile} from '../profile/ProfileProvider'
import {ProofForm} from './ProofForm'
const PRESETS = [15, 25, 45, 60]
export function FocusTimer({onClose}: {onClose: (saved: boolean) => void}) {
  const [len, setLen] = useState(25); const [acc, setAcc] = useState(0); const [from, setFrom] = useState(0); const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false); const [er, setEr] = useState(''); const [saved, setSaved] = useState(0)
  const uid = useProfile().profile!.id; const [sid, setSid] = useState(''); const [posted, setPosted] = useState(false)
  const running = from > 0, elapsed = acc + (running ? now - from : 0), total = len * 60000, left = Math.max(0, total - elapsed)
  useEffect(() => { if (!running) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [running])
  async function finish(minutes: number) {
    if (minutes < 1) return onClose(false); setBusy(true); setEr('')
    try {
      if (sid) { const {data, error} = await supabase.rpc('finish_focus', {p_session: sid, p_minutes: minutes}); if (error) throw error; minutes = data as number } else await logStudy(minutes)
      setFrom(0); setSaved(minutes) } catch { setEr('Could not save your time. Try again.'); setBusy(false) }
  }
  useEffect(() => { if (running && !busy && !saved && elapsed >= total) void finish(len) }) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(!!saved) }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) })
  const toggle = () => { if (!running && !elapsed) supabase.rpc('start_focus').then(({data}) => setSid((data as string | null) ?? '')); if (running) { setAcc(elapsed); setFrom(0) } else { setNow(Date.now()); setFrom(Date.now()) } }
  const mm = String(Math.floor(left / 60000)).padStart(2, '0'), ss = String(Math.floor(left / 1000) % 60).padStart(2, '0')
  return <div className="spv" role="dialog" aria-modal="true" aria-label="Focus session"><div className="focus">
    {saved ? <><h2>✓ Saved {saved} {saved === 1 ? 'minute' : 'minutes'}</h2>{posted ? <p role="status">Proof card posted to your feed.</p> : sid && saved >= 10 ? <ProofForm session={sid} minutes={saved} uid={uid} onDone={() => setPosted(true)}/> : <p>Nice work. Sessions of 10 minutes or more can be posted as proof.</p>}<button className="btn o" onClick={() => onClose(true)}>Done</button></> : <>
      <h2>Focus session</h2>
      <div role="timer" aria-live="off" className="clock">{mm}:{ss}</div>
      <div role="radiogroup" aria-label="Session length" className="row" style={{justifyContent: 'center'}}>{PRESETS.map(m => <button key={m} type="button" role="radio" aria-checked={len === m} disabled={elapsed > 0} className={len === m ? 'chip on' : 'chip'} onClick={() => setLen(m)}>{m} min</button>)}</div>
      {er && <div className="err" role="alert">✕ {er}</div>}
      <button className="btn" onClick={toggle} disabled={busy}>{running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}</button>
      {elapsed >= 60000 && <button className="btn o" onClick={() => finish(Math.min(len, Math.floor(elapsed / 60000)))} disabled={busy}>Finish and save {Math.floor(elapsed / 60000)} min</button>}
      <button className="link" onClick={() => onClose(false)}>Cancel</button></>}
  </div></div>
}
