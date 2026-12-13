import {useRef} from 'react'
import {VoiceRecorder} from './VoiceRecorder'
import {postFileInfo, fmtSize} from '../lib/upload'
import type {PostItem} from '../feed/types'
function put(list: PostItem[], it: PostItem): PostItem[] {
  if (it.kind === 'image') {
    if (list.some(x => x.kind !== 'image')) throw new Error('Photos cannot be mixed with a PDF, audio or video. Remove that file first.')
    if (list.length >= 10) throw new Error('Up to 10 photos per post.')
  } else if (list.length) throw new Error('Add only one PDF, audio or video, and not together with photos. Remove the other files first.')
  return [...list, it]
}
export function MediaPicker({items, onChange, onError}: {items: PostItem[]; onChange: (l: PostItem[]) => void; onError: (m: string) => void}) {
  const ref = useRef<HTMLInputElement>(null)
  function add(files: FileList | null) {
    onError('')
    try { let next = items; for (const f of Array.from(files ?? [])) { const i = postFileInfo(f); next = put(next, {kind: i.kind, file: f, ext: i.ext, mime: i.mime}) } onChange(next) }
    catch (e) { onError(e instanceof Error ? e.message : 'Could not add that file.') }
  }
  function voice(b: Blob, mime: string, ext: string, secs: number) {
    onError('')
    try { onChange(put(items, {kind: 'audio', file: new File([b], `Voice note (${secs}s).${ext}`, {type: mime}), ext, mime})) }
    catch (e) { onError(e instanceof Error ? e.message : 'Could not add the voice note.') }
  }
  return <div className="field"><label htmlFor="mf">Photos (up to 10), or one PDF, video or audio</label>
    <input ref={ref} id="mf" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/ogg,.mp3,.m4a,.ogg" onChange={e => { add(e.target.files); e.target.value = '' }}/>
    <div className="row"><span className="mut small">or record a voice note:</span><VoiceRecorder onDone={voice}/></div>
    {items.length > 0 && <ul className="mlist">{items.map((it, i) => <li key={i} className="row"><span>{it.file.name} <span className="mut small">({fmtSize(it.file.size)})</span></span>
      <button type="button" className="link" onClick={() => onChange(items.filter((_, k) => k !== i))} aria-label={`Remove ${it.file.name}`}>Remove</button></li>)}</ul>}
  </div>
}
