import {useState} from 'react'
import {PRESETS, savedWall, setWall, wallFromFile} from '../lib/wallpaper'
export function WallpaperPicker() {
  const [v, setV] = useState(savedWall); const [er, setEr] = useState('')
  const run = async (fn: () => void | Promise<void>) => { setEr(''); try { await fn(); setV(savedWall()) } catch { setEr('Could not use this image. Try a smaller JPG or PNG.') } }
  return <section><h2 className="h2">Wallpaper</h2>
    <p className="mut small">Best size: 1080 × 2400 px (9:20, portrait), JPG or PNG. Other sizes are cropped from the centre. Keep faces and text in the middle. Saved on this phone only.</p>
    <div className="walls"><button aria-pressed={!v} onClick={() => run(() => setWall(''))}>None</button>
      {Object.entries(PRESETS).map(([n, css]) => <button key={n} aria-pressed={v === n} style={{backgroundImage: css, color: n === 'Midnight' ? '#fff' : '#0B1B3A'}} onClick={() => run(() => setWall(n))}>{n}</button>)}</div>
    <label className="btn o">Choose from gallery<input className="sr" type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) run(() => wallFromFile(f)); e.target.value = '' }}/></label>
    {er && <div className="err" role="alert">{er}</div>}</section>
}
