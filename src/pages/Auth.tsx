import {Quote} from '../components/Quote'
import {useEffect, useState, FormEvent} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {supabase, recoveryClient} from '../lib/supabase'
import {GoogleButton} from '../components/GoogleButton'
import {Shell, Field, Password} from '../components/ui'
import {SITE} from '../lib/site'
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)
const Consent = () => <p className="mut small center2">By continuing you confirm you are 18 or older and agree to the <a href={`${import.meta.env.BASE_URL}terms.html`} target="_blank" rel="noopener">Terms</a> and <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener">Privacy Policy</a>.</p>
export function Welcome() {
  return <main className="page hero auth"><div className="brand"><img src={`${import.meta.env.BASE_URL}logo-full.png`} alt="EDURA" width="220"/></div><h1 className="big">Learn. Connect. Grow.</h1>
    <p className="mut">A social community built for people who want to learn, share knowledge and build real skills.</p>
    <GoogleButton/><Link className="link center2" to="/login">Have an email account? Log in</Link><Consent/></main>
}
export function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [er, setEr] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); const x: Record<string, string> = {}
    if (!email) x.email = 'Enter your email'; else if (!emailOk(email)) x.email = 'Enter a valid email'
    if (!pw) x.pw = 'Enter your password'
    setEr(x); if (Object.keys(x).length) return
    setBusy(true); const {error} = await supabase.auth.signInWithPassword({email, password: pw}); setBusy(false)
    if (error) setEr({form: /invalid login|not confirmed/i.test(error.message) ? 'Could not log in. Check your details, or use Continue with Google with the same email.' : 'Something went wrong. Check your connection and try again.'})
  }
  return <Shell title="Welcome"><GoogleButton/><Consent/>
    <details><summary className="center2">Log in to an existing email account</summary><form onSubmit={submit} noValidate>{er.form && <div className="card err" role="alert">{er.form}</div>}
      <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} error={er.email}/>
      <Password label="Password" name="pw" autoComplete="current-password" value={pw} onChange={setPw} error={er.pw}/>
      <button className="btn" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button></form>
      <p className="center2"><Link to="/forgot">Forgot password?</Link></p></details><Quote/></Shell>
}
export function Forgot() {
  const [email, setEmail] = useState(''); const [er, setEr] = useState(''); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!emailOk(email)) return setEr('Enter a valid email')
    setBusy(true); await recoveryClient().auth.resetPasswordForEmail(email, {redirectTo: `${SITE}/reset`}); setBusy(false); setSent(true)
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
