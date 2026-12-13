import {useEffect, useState} from 'react'
const SLIDES = ['Small steps every day become big results.', 'Learn it today. Teach it tomorrow.', 'Your future is built one focused hour at a time.']
export function Intro() {
  const [on, setOn] = useState(() => { try { return !sessionStorage.getItem('edura.intro') } catch { return true } })
  const [i, setI] = useState(0)
  const done = () => { try { sessionStorage.setItem('edura.intro', '1') } catch { /* shows again next launch */ } setOn(false) }
  useEffect(() => { if (!on) return; const t = setTimeout(() => i < SLIDES.length - 1 ? setI(i + 1) : done(), 2200); return () => clearTimeout(t) }, [on, i])
  if (!on) return null
  return <div className="intro" role="dialog" aria-label="Welcome to EDURA">
    <img src={`${import.meta.env.BASE_URL}logo-full.png`} alt="EDURA"/>
    <p key={i}>{SLIDES[i]}</p>
    <div className="dots">{SLIDES.map((_, k) => <i key={k} className={k === i ? 'on' : ''}/>)}</div>
    <button onClick={done}>Skip</button></div>
}
