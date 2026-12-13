import {useEffect, useState} from 'react'
import {QUOTES} from '../lib/quotes'
const pick = (not: number) => { let k = Math.floor(Math.random() * QUOTES.length); if (k === not) k = (k + 1) % QUOTES.length; return k }
export function Quote() {
  const [i, setI] = useState(() => pick(-1))
  useEffect(() => { const t = setInterval(() => setI(n => pick(n)), 8000); return () => clearInterval(t) }, [])
  return <figure className="qbox" aria-label="A little motivation"><blockquote key={i}>{QUOTES[i]}</blockquote></figure>
}
