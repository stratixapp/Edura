import {useState} from 'react'
export function Chips({options, value, onChange}: {options: string[]; value: string[]; onChange: (v: string[]) => void}) {
  return <div role="group">{options.map(o => { const on = value.includes(o); return <button type="button" key={o} className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => onChange(on ? value.filter(x => x !== o) : [...value, o])}>{o}</button> })}</div>
}
export function SkillsEditor({value, onChange}: {value: string[]; onChange: (v: string[]) => void}) {
  const [t, setT] = useState('')
  function add() {
    const s = t.trim().slice(0, 30); setT('')
    if (!s || value.length >= 30 || value.some(x => x.toLowerCase() === s.toLowerCase())) return
    onChange([...value, s])
  }
  return <div><div>{value.map(s => <span className="chip on" key={s}>{s}<button type="button" className="x" aria-label={`Remove ${s}`} onClick={() => onChange(value.filter(x => x !== s))}>×</button></span>)}</div>
    <div className="row"><input className="in" value={t} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} placeholder="Add a skill, e.g. Excel" aria-label="Add a skill" maxLength={30}/><button type="button" className="btn o sm" onClick={add}>Add</button></div></div>
}
