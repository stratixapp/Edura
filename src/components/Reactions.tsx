import {useState} from 'react'
import type {Rx} from '../messaging/api'
export const KINDS: [string, string, string][] = [['like', '👍', 'Like'], ['love', '❤️', 'Love'], ['laugh', '😂', 'Laugh'], ['wow', '😮', 'Wow'], ['thanks', '🙏', 'Thanks']]
export function Reactions({rows, me, onToggle, disabled}: {rows: Rx[]; me: string; onToggle: (kind: string) => void; disabled?: boolean}) {
  const [open, setOpen] = useState(false)
  const counts = KINDS.map(([k, e, l]) => ({k, e, l, n: rows.filter(r => r.kind === k).length, mine: rows.some(r => r.kind === k && r.user_id === me)})).filter(x => x.n > 0)
  return <span className="rx">{counts.map(c => <button key={c.k} className={c.mine ? 'chip on rxc' : 'chip rxc'} aria-pressed={c.mine} aria-label={`${c.l}, ${c.n}`} disabled={disabled} onClick={() => onToggle(c.k)}>{c.e} {c.n}</button>)}
    {!disabled && <span className="menu"><button className="link small" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>React</button>
      {open && <div className="dropdown" role="menu" style={{flexDirection: 'row', minWidth: 0}}>{KINDS.map(([k, e, l]) => <button key={k} role="menuitem" className="link" aria-label={l} onClick={() => { onToggle(k); setOpen(false) }}>{e}</button>)}</div>}</span>}</span>
}
