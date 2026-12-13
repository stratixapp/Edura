import {useCallback, useEffect, useState} from 'react'
import {supabase} from '../lib/supabase'
export function TwoFactor() {
  const [factors, setFactors] = useState<{id: string}[] | null>(null); const [fail, setFail] = useState(false); const [setup, setSetup] = useState<{id: string; qr: string; secret: string} | null>(null)
  const [code, setCode] = useState(''); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  const load = useCallback(() => { setFail(false); supabase.auth.mfa.listFactors().then(({data, error}) => { if (error) setFail(true); else setFactors(data.totp) }) }, [])
  useEffect(() => { load() }, [load])
  async function start() {
    setEr(''); setBusy(true)
    const all = await supabase.auth.mfa.listFactors()
    for (const f of all.data?.all ?? []) if (f.status === 'unverified') await supabase.auth.mfa.unenroll({factorId: f.id})
    const {data, error} = await supabase.auth.mfa.enroll({factorType: 'totp', friendlyName: `EDURA ${Date.now()}`}); setBusy(false)
    if (error || !data) return setEr('Could not start two-factor setup. Try again.')
    setSetup({id: data.id, qr: data.totp.qr_code, secret: data.totp.secret})
  }
  async function verify() {
    if (!setup) return; setEr(''); if (!/^\d{6}$/.test(code)) return setEr('Enter the 6-digit code'); setBusy(true)
    const {error} = await supabase.auth.mfa.challengeAndVerify({factorId: setup.id, code}); setBusy(false)
    if (error) return setEr('That code is not correct. Try again.')
    setSetup(null); setCode(''); load()
  }
  async function disable(id: string) {
    if (!window.confirm('Turn off two-factor authentication?')) return; setEr('')
    const {error} = await supabase.auth.mfa.unenroll({factorId: id}); if (error) return setEr('Could not turn it off. Sign in again with your code and retry.'); load()
  }
  if (fail) return <div className="err">✕ Could not load two-factor settings. <button className="link" onClick={load}>Try again</button></div>
  if (!factors) return <div className="sk" style={{height: 40}}/>
  return <div>{er && <div className="err" role="alert">✕ {er}</div>}
    {setup ? <div className="card"><p style={{marginTop: 0}}>Scan this QR code with an authenticator app (Google Authenticator, Authy, 1Password), then enter the 6-digit code.</p>
      <img src={setup.qr} alt="QR code for your authenticator app" width={180} height={180} style={{background: '#fff', padding: 6, borderRadius: 8}}/>
      <p className="mut small">Cannot scan? Enter this key manually: <code>{setup.secret}</code></p>
      <label htmlFor="mfa-code">6-digit code</label><input id="mfa-code" className="in" inputMode="numeric" maxLength={6} autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))}/>
      <div className="row" style={{marginTop: 8}}><button className="btn o sm" onClick={() => { setSetup(null); setCode('') }}>Cancel</button><button className="btn sm" disabled={busy} onClick={verify}>{busy ? 'Checking…' : 'Turn on'}</button></div></div>
    : factors.length ? <div className="li"><span>Two-factor authentication is <b>on</b></span><button className="btn o sm" onClick={() => disable(factors[0].id)}>Turn off</button></div>
    : <><p className="mut small" style={{marginTop: 0}}>Add a second step at sign-in with an authenticator app.</p><button className="btn o sm" disabled={busy} onClick={start}>{busy ? 'Starting…' : 'Set up two-factor authentication'}</button></>}</div>
}
