import {GoogleButton} from '../components/GoogleButton'
import {useEffect, useState} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {useAuth} from '../auth/AuthProvider'
import {Field} from '../components/ui'
import {deleteAccount} from '../safety/api'
import {unregisterPush} from '../native/push'
const REASONS = ['I no longer use EDURA', 'Privacy concerns', 'Too many notifications', 'Found another platform', 'Other']
export function DeleteAccount() {
  const {session} = useAuth(); const nav = useNavigate(); const [step, setStep] = useState(1); const [reason, setReason] = useState(''); const [pw, setPw] = useState(''); const [typed, setTyped] = useState(''); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false); const [factor, setFactor] = useState<string | null>(null)
  const googleOnly = !session?.user.identities?.some(i => i.provider === 'email')
  const fresh = Date.now() - new Date(session?.user.last_sign_in_at ?? 0).getTime() < 9 * 60000
  useEffect(() => { supabase.auth.mfa.listFactors().then(({data}) => setFactor(data?.totp?.[0]?.id ?? null)) }, [])
  // Accounts with two-factor prove themselves with a fresh authenticator code; everyone else re-enters their password.
  async function verify() {
    setEr(''); setBusy(true)
    if (factor) {
      if (!/^\d{6}$/.test(pw)) { setBusy(false); return setEr('Enter the 6-digit code') }
      const {error} = await supabase.auth.mfa.challengeAndVerify({factorId: factor, code: pw}); setBusy(false)
      if (error) return setEr('That code is not correct.'); setPw(''); return setStep(3)
    }
    if (!pw) { setBusy(false); return setEr('Enter your password') }
    const {error} = await supabase.auth.signInWithPassword({email: session!.user.email!, password: pw}); setBusy(false)
    if (error) return setEr('Incorrect password.'); setPw(''); setStep(3)
  }
  async function del() {
    setBusy(true); setEr('')
    try { await unregisterPush().catch(() => {}); await deleteAccount(reason); nav('/account-deleted', {replace: true}); setTimeout(() => { supabase.auth.signOut({scope: 'local'}) }, 50) }
    catch (e) { setEr(e instanceof Error && (e.message === 'reauth_required' || e.message === 'mfa_required') ? 'For your security, go back one step, confirm again, then retry.' : 'Could not finish deleting your account. Check your connection and try again.'); setBusy(false) }
  }
  return <main className="page"><Link to="/settings" className="link">← Cancel</Link><h1>Delete account</h1>
    <div className="card" role="alert"><b>Deleting your account is permanent.</b><p className="mut" style={{margin: '6px 0 0'}}>This removes your profile, posts, comments, uploaded notes and files, saved content, group memberships, messages you sent and your learning history. It cannot be undone.</p></div>
    <p className="mut small">Step {step} of 3</p>
    {step === 1 && <><h2 className="h2">Why are you leaving?</h2><div role="radiogroup">{REASONS.map(r => <button key={r} role="radio" aria-checked={reason === r} className={reason === r ? 'chip on' : 'chip'} onClick={() => setReason(r)}>{r}</button>)}</div>
      <button className="btn" disabled={!reason} onClick={() => setStep(2)}>Continue</button></>}
    {step === 2 && googleOnly && !factor && (fresh ? <button className="btn" onClick={() => setStep(3)}>Continue</button> : <><p>Confirm it is you with Google, then open Delete account again within 9 minutes.</p><GoogleButton hint={session?.user.email} label="Verify with Google"/></>)}
    {step === 2 && !(googleOnly && !factor) && <><Field label={factor ? 'Enter your 6-digit authentication code' : 'Confirm your password'} name="dpw" type={factor ? 'text' : 'password'} inputMode={factor ? 'numeric' : undefined} maxLength={factor ? 6 : undefined} autoComplete={factor ? 'one-time-code' : 'current-password'} value={pw} error={er} onChange={e => setPw(factor ? e.target.value.replace(/\D/g, '') : e.target.value)}/><button className="btn" disabled={busy} onClick={verify}>{busy ? 'Checking…' : 'Continue'}</button></>}
    {step === 3 && <><Field label="Type DELETE to confirm" name="dt" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)}/>{er && <div className="err" role="alert">✕ {er}</div>}
      <button className="btn d" disabled={typed !== 'DELETE' || busy} onClick={del}>{busy ? 'Deleting…' : 'Permanently delete account'}</button></>}</main>
}
export function AccountDeleted() {
  return <main className="page hero"><b className="logo">EDURA</b><h1>Your EDURA account has been deleted.</h1><p className="mut">You have been signed out on this device.</p><Link className="btn" to="/welcome">Return to home</Link></main>
}
