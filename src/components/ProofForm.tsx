import {useState} from 'react'
import {supabase} from '../lib/supabase'
import {resizeWebp} from '../lib/image'
export function ProofForm({session, minutes, uid, onDone}: {session: string; minutes: number; uid: string; onDone: () => void}) {
  const [subject, setSubject] = useState(''); const [note, setNote] = useState(''); const [photo, setPhoto] = useState<File | null>(null); const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  async function post() {
    if (subject.trim().length < 2 || !note.trim()) return setEr('Add the subject and one line about what you studied.')
    setBusy(true); setEr(''); let path = ''
    try {
      const media = []
      if (photo) {
        const body = await resizeWebp(photo); path = `${uid}/${crypto.randomUUID()}.webp`
        const up = await supabase.storage.from('post-files').upload(path, body, {contentType: 'image/webp'}); if (up.error) throw up.error
        media.push({kind: 'image', path, name: photo.name.slice(0, 200), size: body.size})
      }
      const {error} = await supabase.rpc('publish_proof', {p_session: session, p_subject: subject, p_note: note, p_media: media}); if (error) throw error
      onDone()
    } catch { if (path) await supabase.storage.from('post-files').remove([path]); setEr('Could not post. Try again.'); setBusy(false) }
  }
  return <div><p>Share your {minutes} verified minutes</p>
    <input className="in" aria-label="Subject" placeholder="Subject, e.g. Accountancy" maxLength={40} value={subject} onChange={e => setSubject(e.target.value)}/>
    <textarea className="in ta" aria-label="What you studied" placeholder="What did you learn?" maxLength={500} value={note} onChange={e => setNote(e.target.value)}/>
    <label className="btn o">{photo ? 'Photo added' : 'Add a photo of your notes'}<input className="sr" type="file" accept="image/*" onChange={e => setPhoto(e.target.files?.[0] ?? null)}/></label>
    {er && <div className="err" role="alert">{er}</div>}
    <button className="btn" disabled={busy} onClick={post}>{busy ? 'Posting…' : 'Post proof card'}</button></div>
}
