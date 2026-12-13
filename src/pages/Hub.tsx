import {useEffect, useState} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {resizeWebp} from '../lib/image'
import {useProfile} from '../profile/ProfileProvider'
import {VoiceRecorder} from '../components/VoiceRecorder'
type Row = {name: string; minutes: number; me: boolean}
export function Hub() {
  const p = useProfile().profile!; const nav = useNavigate(); const [subject, setSubject] = useState(''); const [text, setText] = useState(''); const [photo, setPhoto] = useState<File | null>(null)
  const [topic, setTopic] = useState(''); const [busy, setBusy] = useState(false); const [er, setEr] = useState(''); const [room, setRoom] = useState<Row[]>([]); const [helped, setHelped] = useState(0)
  useEffect(() => { supabase.rpc('war_room').then(({data}) => setRoom((data as Row[]) ?? [])); supabase.rpc('helper_count', {p_user: p.id}).then(({data}) => setHelped(data ?? 0)) }, [p.id])
  async function send(fn: string, args: Record<string, unknown>, file: Blob, kind: 'image' | 'audio', mime: string, ext: string) {
    setBusy(true); setEr(''); let path = ''
    try {
      const media = []
      if (file.size) {
        path = `${p.id}/${crypto.randomUUID()}.${ext}`
        const up = await supabase.storage.from('post-files').upload(path, file, {contentType: mime}); if (up.error) throw up.error
        media.push({kind, path, name: `${kind}.${ext}`, size: file.size})
      }
      const {data, error} = await supabase.rpc(fn, {...args, p_media: media}); if (error) throw error
      nav(`/post/${data}`)
    } catch { if (path) await supabase.storage.from('post-files').remove([path]); setEr('Could not post. One doubt is allowed every 10 minutes. Check your connection and try again.'); setBusy(false) }
  }
  async function ask() {
    if (subject.trim().length < 2 || !text.trim()) return setEr('Add a subject and your doubt.')
    try { await send('ask_doubt', {p_subject: subject, p_text: text}, photo ? await resizeWebp(photo) : new Blob(), 'image', 'image/webp', 'webp') } catch { setEr('Could not read that photo.') }
  }
  return <main className="page"><h1>Study hub</h1>{helped > 0 && <p className="chip on">Helper badge: {helped} doubts solved</p>}{er && <div className="err" role="alert">{er}</div>}
    <section className="card"><h2 className="h2">Doubt SOS</h2><p className="mut">People who list this subject get notified. 15 minute timer.</p>
      <input className="in" aria-label="Doubt subject" placeholder="Subject" maxLength={40} value={subject} onChange={e => setSubject(e.target.value)}/>
      <textarea className="in ta" aria-label="Your doubt" placeholder="What are you stuck on?" maxLength={1000} value={text} onChange={e => setText(e.target.value)}/>
      <label className="btn o">{photo ? 'Photo added' : 'Add photo'}<input className="sr" type="file" accept="image/*" onChange={e => setPhoto(e.target.files?.[0] ?? null)}/></label>
      <button className="btn" disabled={busy} onClick={ask}>Send SOS</button></section>
    <section className="card"><h2 className="h2">Teach Back</h2><p className="mut">Explain one topic in your voice, in about 60 seconds.</p>
      <input className="in" aria-label="Topic" placeholder="Topic, e.g. Depreciation" maxLength={100} value={topic} onChange={e => setTopic(e.target.value)}/>
      {topic.trim().length >= 3 && <VoiceRecorder max={60} disabled={busy} onDone={(b, mime, ext) => send('teach_back', {p_topic: topic}, b, 'audio', mime, ext)}/>}</section>
    <section className="card"><h2 className="h2">Exam War Room</h2>{room.length ? <><p className="mut">{p.exam_target}: today’s study minutes</p>{room.map((r, i) => <div key={i} className="li"><span>{i + 1}. {r.me ? 'You' : r.name}</span><b>{r.minutes} min</b></div>)}<Link className="btn o" to="/">Start a focus session</Link></> : <Link to="/profile/edit">Set your exam goal to enter your room</Link>}</section></main>
}
