import {useRef, useState} from 'react'
import {Avatar} from './ui'
import {uploadAvatar, removeAvatar} from '../lib/avatar'
export function AvatarPicker({uid, name, url, onChange}: {uid: string; name: string; url: string | null; onChange: (u: string | null) => Promise<void>}) {
  const gal = useRef<HTMLInputElement>(null); const cam = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  async function run(fn: () => Promise<void>) { setEr(''); setBusy(true); try { await fn() } catch (e) { setEr(e instanceof Error ? e.message : 'Something went wrong. Try again.') } setBusy(false) }
  const pick = (f?: File) => f && run(async () => onChange(await uploadAvatar(uid, f)))
  const remove = () => run(async () => { await removeAvatar(uid); await onChange(null) })
  return <div className="row" style={{margin: '12px 0'}}><Avatar name={name} url={url} size={76}/>
    <div><input ref={gal} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }}/>
      <input ref={cam} type="file" accept="image/*" capture="user" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }}/>
      <div className="row"><button type="button" className="btn o sm" disabled={busy} onClick={() => gal.current?.click()}>{busy ? 'Working…' : url ? 'Replace' : 'Gallery'}</button>
        <button type="button" className="btn o sm" disabled={busy} onClick={() => cam.current?.click()}>Camera</button>
        {url && <button type="button" className="link" disabled={busy} onClick={remove}>Remove</button>}</div>
      {er && <div className="err" role="alert">✕ {er}</div>}</div></div>
}
