import {useEffect, useState} from 'react'
import {supabase} from '../lib/supabase'
export function SubscribeCard({classId, creatorId, me}: {classId: string; creatorId: string | null; me: string}) {
  const [link, setLink] = useState(''); const [u, setU] = useState(''); const [open, setOpen] = useState(false); const [msg, setMsg] = useState('')
  const own = creatorId === me
  useEffect(() => { supabase.from('class_premium_links').select('url').eq('class_id', classId).maybeSingle().then(({data}) => { setLink(data?.url ?? ''); setU(data?.url ?? '') }) }, [classId])
  async function save() {
    const {error} = await supabase.from('class_premium_links').upsert({class_id: classId, url: u})
    if (error) return setMsg('Could not save. The link must start with https://')
    setLink(u); setMsg('Saved')
  }
  if (own) return <div className="card"><b>Subscriber live class</b> <span className="chip on">FREE</span>
    <label className="field">Live class link<input className="in" value={u} onChange={e => setU(e.target.value)}/></label>
    <button className="btn" onClick={save}>Save link</button>{msg && <p role="status">{msg}</p>}</div>
  if (!link) return null
  return <div className="card"><b>Subscriber live class</b> <span className="chip on">FREE</span>
    <button className="btn" onClick={() => setOpen(true)}>Subscribe</button>
    {open && <div className="pop" onClick={() => setOpen(false)}><div className="glass" role="dialog" aria-modal="true" aria-label="Free subscription" onClick={e => e.stopPropagation()}>
      <span className="chip on">FREE</span><h2 className="h2">Subscription is free</h2><p className="mut">No payment needed. Join this live class now.</p>
      <a className="btn" href={link} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>Join live class</a>
      <button className="btn o" onClick={() => setOpen(false)}>Close</button></div></div>}</div>
}
