import {useEffect, useState} from 'react'
import {signPostFiles} from '../feed/api'
import type {MediaItem} from '../feed/types'
function Other({item}: {item: MediaItem}) {
  const [u, setU] = useState(''); const [er, setEr] = useState(false)
  async function sign() { return (await signPostFiles([item.path]))[item.path] }
  if (u && item.kind === 'video') return <video controls autoPlay playsInline preload="metadata" src={u} style={{width: '100%', borderRadius: 10}}/>
  if (u && item.kind === 'audio') return <audio controls autoPlay src={u}/>
  const label = item.kind === 'pdf' ? `Open PDF: ${item.name}` : item.kind === 'video' ? 'Play video' : `Play ${item.name}`
  return <button className="btn o sm" onClick={async () => {
    setEr(false)
    if (item.kind === 'pdf') { const w = window.open('', '_blank'); try { const url = await sign(); if (w) { w.opener = null; w.location.href = url } else window.open(url, '_blank', 'noopener') } catch { w?.close(); setEr(true) } return }
    try { setU(await sign()) } catch { setEr(true) }
  }}>{er ? 'Try again' : label}</button>
}
export function PostMedia({items}: {items: MediaItem[]}) {
  const images = items.filter(i => i.kind === 'image'), other = items.find(i => i.kind !== 'image')
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => { if (!images.length) return; let live = true; signPostFiles(images.map(i => i.path)).then(r => { if (live) setUrls(r) }).catch(() => {}); return () => { live = false } }, [items]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div>
    {images.length > 0 && <div className={images.length === 1 ? 'mgrid one' : 'mgrid'}>{images.map(i => urls[i.path] ? <img key={i.path} src={urls[i.path]} alt="Attached by author" loading="lazy"/> : <div key={i.path} className="sk" style={{height: 120}}/>)}</div>}
    {other && <Other item={other}/>}
  </div>
}
