import {useState, ReactNode, InputHTMLAttributes} from 'react'
export function Shell({title, sub, children}: {title: string; sub?: string; children: ReactNode}) {
  return <main className="page auth"><div className="brand"><img src={`${import.meta.env.BASE_URL}logo-full.png`} alt="EDURA" width="220"/></div><div className="glass"><h1>{title}</h1>{sub && <p className="mut">{sub}</p>}{children}</div></main>
}
export function Field({label, error, ...p}: {label: string; error?: string} & InputHTMLAttributes<HTMLInputElement>) {
  const id = p.name!
  return <div className="field"><label htmlFor={id}>{label}</label><input id={id} className={error ? 'in bad' : 'in'} aria-invalid={!!error} aria-describedby={error ? id + '-e' : undefined} {...p}/>{error && <div id={id + '-e'} className="err" role="alert">✕ {error}</div>}</div>
}
export function Password(p: {label: string; name: string; error?: string; autoComplete: string; value: string; onChange: (v: string) => void}) {
  const [show, setShow] = useState(false)
  return <div><Field label={p.label} name={p.name} type={show ? 'text' : 'password'} autoComplete={p.autoComplete} value={p.value} onChange={e => p.onChange(e.target.value)} error={p.error}/>
    <button type="button" className="link" onClick={() => setShow(s => !s)}>{show ? 'Hide' : 'Show'} password</button></div>
}
export function Avatar({name, url, size = 38}: {name: string; url?: string | null; size?: number}) {
  const st = {width: size, height: size, fontSize: size / 2.4}
  return url ? <img className="av" src={url} alt="" style={st}/> : <div className="av" style={st} aria-hidden="true">{(name[0] || '?').toUpperCase()}</div>
}
