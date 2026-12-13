import {Quote} from '../components/Quote'
import {useEffect, useRef, useState, FormEvent} from 'react'
import {Link, useNavigate, useLocation} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {Shell, Field, Password} from '../components/ui'
import {SITE} from '../lib/site'
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)
export function Welcome() {
  return <main className="page hero auth"><div className="brand"><img src={`${import.meta.env.BASE_URL}logo-full.png`} alt="EDURA" width="220"/></div><h1 className="big">Learn. Connect. Grow.</h1>
    <p className="mut">A social community built for people who want to learn, share knowledge and build real skills.</p>
    <Link className="btn" to="/signup">Create account</Link><Link className="btn o" to="/login">Log in</Link>
    <p className="mut small">By continuing, you agree to EDURA's Terms and Privacy Policy.</p></main>
}
export function Login() {
  const nav = useNavigate(); const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [er, setEr] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); const x: Record<string, string> = {}
    if (!email) x.email = 'Enter your email'; else if (!emailOk(email)) x.email = 'Enter a valid email'
    if (!pw) x.pw = 'Enter your password'
    setEr(x); if (Object.keys(x).length) return
    setBusy(true); const {error} = await supabase.auth.signInWithPassword({email, password: pw}); setBusy(false)
    if (!error) return
    if (/not confirmed/i.test(error.message)) { await supabase.auth.resend({type: 'signup', email}); nav('/verify', {state: {email}}) }
    else if (/invalid login/i.test(error.message)) setEr({form: 'Wrong email or password.'})
    else setEr({form: 'Something went wrong. Check your connection and try again.'})
  }
  return <Shell title="Welcome back"><form onSubmit={submit} noValidate>{er.form && <div className="card err" role="alert">{er.form}</div>}
    <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} error={er.email}/>
    <Password label="Password" name="pw" autoComplete="current-password" value={pw} onChange={setPw} error={er.pw}/>
    <button className="btn" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button></form>
    <p className="center2"><Link to="/forgot">Forgot password?</Link></p><p className="mut center2">New here? <Link to="/signup">Create account</Link></p></Shell>
}
export function Signup() {
  const nav = useNavigate(); const [f, setF] = useState({name: '', username: '', email: '', pw: '', pc: ''}); const [er, setEr] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false); const [ua, setUa] = useState<'' | 'ok' | 'taken' | 'error'>(''); const [agree, setAgree] = useState(false)
  const set = (k: keyof typeof f) => (v: string) => setF(s => ({...s, [k]: v}))
  const score = (f.pw.length > 7 ? 1 : 0) + (/\d/.test(f.pw) ? 1 : 0) + (/[A-Z]/.test(f.pw) ? 1 : 0) + (/[^\w]/.test(f.pw) ? 1 : 0)
  useEffect(() => {
    setUa(''); const u = f.username.toLowerCase(); if (!/^[a-z0-9_]{3,20}$/.test(u)) return
    let live = true
    const t = setTimeout(async () => { const {data, error} = await supabase.rpc('is_username_available', {u}); if (live) setUa(error ? 'error' : data ? 'ok' : 'taken') }, 400)
    return () => { live = false; clearTimeout(t) }
  }, [f.username])
  async function submit(e: FormEvent) {
    e.preventDefault(); const x: Record<string, string> = {}
    if (!f.name.trim()) x.name = 'Name is required'
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(f.username)) x.username = 'Use 3–20 letters, numbers or underscores'; else if (ua === 'taken') x.username = 'Username already taken'
    if (!emailOk(f.email)) x.email = 'Enter a valid email'
    if (f.pw.length < 8 || !/\d/.test(f.pw)) x.pw = 'Use 8+ characters with a number'
    if (f.pw !== f.pc) x.pc = 'Passwords do not match'
    if (!agree) x.agree = 'Please confirm to continue'
    setEr(x); if (Object.keys(x).length) return
    setBusy(true)
    const {error} = await supabase.auth.signUp({email: f.email, password: f.pw, options: {data: {name: f.name.trim(), username: f.username.toLowerCase(), accepted_terms_at: new Date().toISOString(), age_confirmed_18: true}}})
    setBusy(false)
    if (error) setEr({form: /already/i.test(error.message) ? 'An account with this email already exists. Log in instead.' : 'Could not create your account. Try again.'})
    else nav('/verify', {state: {email: f.email}})
  }
  return <Shell title="Create account"><form onSubmit={submit} noValidate>{er.form && <div className="card err" role="alert">{er.form}</div>}
    <Field label="Full name" name="name" autoComplete="name" value={f.name} onChange={e => set('name')(e.target.value)} error={er.name}/>
    <Field label="Username" name="username" autoComplete="username" value={f.username} onChange={e => { set('username')(e.target.value.trim()); setEr(x => ({...x, username: ''})) }} autoCapitalize="none" error={er.username}/>
    {ua === 'ok' && <div className="ok">✓ Username available</div>}{ua === 'taken' && <div className="err">✕ Username already taken</div>}{ua === 'error' && <div className="err">Could not reach the server to check this name. Check your connection or the database setup.</div>}
    <Field label="Email" name="email" type="email" autoComplete="email" value={f.email} onChange={e => set('email')(e.target.value)} error={er.email}/>
    <Password label="Password" name="pw" autoComplete="new-password" value={f.pw} onChange={set('pw')} error={er.pw}/>
    <div className="bar"><i style={{width: score * 25 + '%'}}/></div><div className="mut small">{f.pw ? ['Weak', 'Weak', 'Fair', 'Good', 'Strong'][score] : ''}</div>
    <Password label="Confirm password" name="pc" autoComplete="new-password" value={f.pc} onChange={set('pc')} error={er.pc}/>
    <label className="row" style={{fontWeight: 400, marginTop: 14, alignItems: 'flex-start'}}><input type="checkbox" checked={agree} aria-describedby={er.agree ? 'agree-e' : undefined} onChange={e => setAgree(e.target.checked)} style={{marginTop: 4}}/><span>I am 18 or older and I agree to the <a href={`${import.meta.env.BASE_URL}legal/terms`} target="_blank" rel="noopener">Terms</a> and <a href={`${import.meta.env.BASE_URL}legal/privacy`} target="_blank" rel="noopener">Privacy Policy</a>.</span></label>{er.agree && <div id="agree-e" className="err" role="alert">✕ {er.agree}</div>}
    <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button></form><Quote/></Shell>
}
export function Verify() {
  const nav = useNavigate(); const email = (useLocation().state as {email?: string} | null)?.email ?? ''
  const [d, setD] = useState<string[]>(Array(6).fill('')); const [er, setEr] = useState(''); const [cd, setCd] = useState(30); const [busy, setBusy] = useState(false); const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => { if (!email) nav('/signup', {replace: true}) }, [email, nav])
  useEffect(() => { if (cd <= 0) return; const t = setTimeout(() => setCd(c => c - 1), 1000); return () => clearTimeout(t) }, [cd])
  function put(i: number, v: string) { const x = [...d]; x[i] = v.replace(/\D/g, '').slice(-1); setD(x); if (x[i] && i < 5) refs.current[i + 1]?.focus() }
  async function verify() {
    const token = d.join(''); if (token.length < 6) return setEr('Enter all 6 digits')
    setBusy(true); const {error} = await supabase.auth.verifyOtp({email, token, type: 'signup'}); setBusy(false)
    if (error) setEr(/expired/i.test(error.message) ? 'This code expired. Resend a new one.' : 'Incorrect code. Try again.')
  }
  async function resend() { const {error} = await supabase.auth.resend({type: 'signup', email}); if (error) setEr('Could not resend yet. Wait a moment.'); else { setEr(''); setCd(30) } }
  return <Shell title="Verify your account" sub={`We sent a 6-digit code to ${email}.`}>
    <div className="otps">{d.map((v, i) => <input key={i} ref={el => { refs.current[i] = el }} className="otp" inputMode="numeric" autoComplete="one-time-code" aria-label={`Digit ${i + 1}`} value={v} onChange={e => put(i, e.target.value)} onKeyDown={e => e.key === 'Backspace' && !v && i > 0 && refs.current[i - 1]?.focus()}/>)}</div>
    {er && <div className="err center2" role="alert">✕ {er}</div>}
    <button className="btn" onClick={verify} disabled={busy}>{busy ? 'Verifying…' : 'Verify'}</button>
    <p className="center2"><button className="link" disabled={cd > 0} onClick={resend}>{cd > 0 ? `Resend code in ${cd}s` : 'Resend code'}</button></p></Shell>
}
export function Forgot() {
  const [email, setEmail] = useState(''); const [er, setEr] = useState(''); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!emailOk(email)) return setEr('Enter a valid email')
    setBusy(true); await supabase.auth.resetPasswordForEmail(email, {redirectTo: `${SITE}/reset`}); setBusy(false); setSent(true)
  }
  if (sent) return <Shell title="Check your email" sub="If an account exists for that address, we sent a reset link."><Link className="btn o" to="/login">Back to login</Link></Shell>
  return <Shell title="Forgot your password?" sub="Enter your email and we'll send a reset link."><form onSubmit={submit} noValidate>
    <Field label="Email" name="email" type="email" value={email} onChange={e => setEmail(e.target.value)} error={er}/><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></form></Shell>
}
export function Reset() {
  const nav = useNavigate(); const [ready, setReady] = useState(false); const [pw, setPw] = useState(''); const [pc, setPc] = useState(''); const [er, setEr] = useState<Record<string, string>>({}); const [done, setDone] = useState(false)
  useEffect(() => { supabase.auth.getSession().then(({data}) => setReady(!!data.session)); const {data: s} = supabase.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') setReady(true) }); return () => s.subscription.unsubscribe() }, [])
  async function submit(e: FormEvent) {
    e.preventDefault(); const x: Record<string, string> = {}
    if (pw.length < 8 || !/\d/.test(pw)) x.pw = 'Use 8+ characters with a number'
    if (pw !== pc) x.pc = 'Passwords do not match'
    setEr(x); if (Object.keys(x).length) return
    const {error} = await supabase.auth.updateUser({password: pw}); if (error) return setEr({pw: error.message})
    await supabase.auth.signOut(); setDone(true)
  }
  if (done) return <Shell title="Password updated successfully."><button className="btn" onClick={() => nav('/login')}>Return to login</button></Shell>
  if (!ready) return <Shell title="Reset link invalid" sub="Open the link from your email again, or request a new one."><Link className="btn" to="/forgot">Request new link</Link></Shell>
  return <Shell title="New password"><form onSubmit={submit} noValidate><Password label="New password" name="pw" autoComplete="new-password" value={pw} onChange={setPw} error={er.pw}/><Password label="Confirm password" name="pc" autoComplete="new-password" value={pc} onChange={setPc} error={er.pc}/><button className="btn">Reset password</button></form></Shell>
}
