import {FormEvent, useEffect, useState} from 'react'
import {Navigate, useNavigate} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {useAuth} from '../auth/AuthProvider'
import {Shell} from '../components/ui'
export function MfaChallenge() {
  const {session, needsMfa, loading, refreshMfa} = useAuth(); const nav = useNavigate()
  const [factor, setFactor] = useState<string | null>(null); const [code, setCode] = useState(''); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { if (session) supabase.auth.mfa.listFactors().then(({data}) => setFactor(data?.totp?.[0]?.id ?? null)) }, [session])
  if (loading) return null
  if (!session) return <Navigate to="/login" replace/>
  if (!needsMfa) return <Navigate to="/" replace/>
  async function verify(e: FormEvent) {
    e.preventDefault(); setEr(''); if (!/^\d{6}$/.test(code)) return setEr('Enter the 6-digit code from your authenticator app'); if (!factor) return setEr('No authenticator is set up on this account.')
    setBusy(true); const {error} = await supabase.auth.mfa.challengeAndVerify({factorId: factor, code}); setBusy(false)
    if (error) return setEr('That code is not correct. Try again.')
    await refreshMfa(); nav('/', {replace: true})
  }
  return <Shell title="Two-factor authentication" sub="Enter the 6-digit code from your authenticator app."><form onSubmit={verify} noValidate>
    <label htmlFor="otp">Authentication code</label><input id="otp" className={er ? 'in bad' : 'in'} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} autoFocus onChange={e => setCode(e.target.value.replace(/\D/g, ''))}/>
    {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" disabled={busy}>{busy ? 'Verifying…' : 'Verify'}</button></form>
    <p className="center2"><button className="link" onClick={() => supabase.auth.signOut()}>Use a different account</button></p></Shell>
}
