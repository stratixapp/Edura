import {FormEvent, useCallback, useEffect, useState} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {useAuth} from '../auth/AuthProvider'
import {useProfile} from '../profile/ProfileProvider'
import {Field} from '../components/ui'
import {ConfirmModal} from '../components/ConfirmModal'
import {TwoFactor} from '../components/TwoFactor'
import {ThemePicker} from '../components/ThemeToggle'
import {WallpaperPicker} from '../components/WallpaperPicker'
import {unregisterPush} from '../native/push'
import {getSettings, saveSettings, changePassword, changeEmail, signOutOthers, listBlocked, listMuted, unblockUser, unmuteUser, Settings as S} from '../safety/api'
import type {Author} from '../feed/types'
function Switch({label, on, onChange}: {label: string; on: boolean; onChange: (v: boolean) => void}) {
  return <button className="li" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span>{label}</span><span className={on ? 'tg on' : 'tg'}><i/></span></button>
}
function People({kind, me}: {kind: 'blocked' | 'muted'; me: string}) {
  const [l, setL] = useState<Author[] | null>(null); const [fail, setFail] = useState(false); const [er, setEr] = useState('')
  const load = useCallback(() => { setFail(false); (kind === 'blocked' ? listBlocked : listMuted)(me).then(setL).catch(() => setFail(true)) }, [kind, me])
  useEffect(() => { load() }, [load])
  async function undo(a: Author) { setEr(''); try { await (kind === 'blocked' ? unblockUser : unmuteUser)(me, a.id); setL(x => x && x.filter(y => y.id !== a.id)) } catch { setEr('Could not update. Try again.') } }
  if (fail) return <div className="err">✕ Could not load. <button className="link" onClick={load}>Try again</button></div>
  if (!l) return <div className="sk" style={{height: 40}}/>
  return <>{er && <div className="err" role="alert">✕ {er}</div>}{l.length === 0 ? <p className="mut small">{kind === 'blocked' ? 'You have not blocked anyone.' : 'You have not muted anyone.'}</p>
    : l.map(a => <div className="row spread li" key={a.id}><span>{a.name} <span className="mut small">@{a.username}</span></span><button className="btn o sm" onClick={() => undo(a)}>{kind === 'blocked' ? 'Unblock' : 'Unmute'}</button></div>)}</>
}
export function Settings() {
  const {session} = useAuth(); const p = useProfile().profile!; const nav = useNavigate(); const email = session?.user.email ?? ''
  const [s, setS] = useState<S | null>(null); const [fail, setFail] = useState(false); const [er, setEr] = useState(''); const [out, setOut] = useState(false); const [busy, setBusy] = useState(false)
  const [pw, setPw] = useState({cur: '', next: '', conf: ''}); const [pe, setPe] = useState(''); const [pm, setPm] = useState(''); const [ne, setNe] = useState(''); const [em, setEm] = useState(''); const [emsg, setEmsg] = useState(''); const [sm, setSm] = useState('')
  const load = useCallback(() => { setFail(false); getSettings(p.id).then(setS).catch(() => setFail(true)) }, [p.id])
  useEffect(() => { load() }, [load])
  async function update(patch: Partial<S>) {
    if (!s) return; const prev = s; const next = {...s, ...patch}; setS(next); setEr('')
    try { await saveSettings(p.id, next) } catch { setS(prev); setEr('Could not save that setting. Try again.') }
  }
  async function pass(e: FormEvent) {
    e.preventDefault(); setPe(''); setPm('')
    if (pw.next.length < 8 || !/\d/.test(pw.next)) return setPe('Use 8+ characters with a number'); if (pw.next !== pw.conf) return setPe('Passwords do not match')
    try { await changePassword(email, pw.cur, pw.next); setPw({cur: '', next: '', conf: ''}); setPm('Password updated.') } catch (x) { setPe(x instanceof Error && /incorrect/.test(x.message) ? x.message : 'Could not update your password. Try again.') }
  }
  async function mail(e: FormEvent) {
    e.preventDefault(); setNe(''); setEmsg(''); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return setNe('Enter a valid email')
    try { await changeEmail(em); setEm(''); setEmsg('Check your inbox to confirm the change.') } catch { setNe('Could not change your email. Try again.') }
  }
  async function logout() { setBusy(true); try { await unregisterPush() } catch { /* offline: the token is dropped by the server on its next failed push */ } await supabase.auth.signOut(); nav('/login', {replace: true}) }
  const sel = (k: 'who_can_message' | 'who_can_comment', label: string) => <div className="field"><label htmlFor={k}>{label}</label><select id={k} className="in" value={s![k]} onChange={e => update({[k]: e.target.value} as Partial<S>)}><option value="everyone">Everyone</option><option value="followers">People who follow me</option><option value="nobody">Nobody</option></select></div>
  return <main className="page"><Link to="/profile" className="link">← Profile</Link><h1>Settings</h1><h2 className="h2">Appearance</h2><ThemePicker/><WallpaperPicker/>
    {fail ? <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" onClick={load}>Try again</button></div> : !s ? <div className="sk" style={{height: 160}}/> : <>
      {er && <div className="err" role="alert">✕ {er}</div>}
      <h2 className="h2">Privacy</h2>{sel('who_can_message', 'Who can message me')}{sel('who_can_comment', 'Who can comment on my posts')}
      <Switch label="Private account (you approve new followers)" on={s.private_account} onChange={v => update({private_account: v})}/>
      <p className="mut small">When private, only approved followers can see your posts and notes. Turning it off approves everyone who is waiting.</p>
      <h2 className="h2">Notifications</h2>
      <Switch label="Activity (helpful, comments, replies, follows)" on={s.notify_activity} onChange={v => update({notify_activity: v})}/><Switch label="Mentions" on={s.notify_mentions} onChange={v => update({notify_mentions: v})}/>
      <Switch label="Groups" on={s.notify_groups} onChange={v => update({notify_groups: v})}/><Switch label="Classes" on={s.notify_classes} onChange={v => update({notify_classes: v})}/><Switch label="Messages" on={s.notify_messages} onChange={v => update({notify_messages: v})}/>
      <Switch label="Push notifications (Android app)" on={s.notify_push} onChange={v => update({notify_push: v})}/><Switch label="Daily email summary of unread notifications" on={s.notify_email} onChange={v => update({notify_email: v})}/>
      <p className="mut small">The first group of switches decides what appears in your notification centre; push and email follow the same choices.</p></>}
    <h2 className="h2">Blocked users</h2><People kind="blocked" me={p.id}/><h2 className="h2">Muted users</h2><People kind="muted" me={p.id}/>
    <h2 className="h2">Account</h2><p className="mut">Signed in as {email}</p>
    <form onSubmit={mail} noValidate><Field label="Change email" name="newemail" type="email" value={em} error={ne} onChange={e => setEm(e.target.value)}/><button className="btn o sm" style={{marginTop: 8}}>Update email</button>{emsg && <div className="ok" role="status">✓ {emsg}</div>}</form>
    <h2 className="h2">Security</h2>
    {session?.user.identities?.some(i => i.provider === 'email') ? <form onSubmit={pass} noValidate><Field label="Current password" name="cur" type="password" autoComplete="current-password" value={pw.cur} onChange={e => setPw({...pw, cur: e.target.value})}/>
      <Field label="New password" name="nxt" type="password" autoComplete="new-password" value={pw.next} onChange={e => setPw({...pw, next: e.target.value})}/>
      <Field label="Confirm new password" name="cnf" type="password" autoComplete="new-password" value={pw.conf} error={pe} onChange={e => setPw({...pw, conf: e.target.value})}/>
      <button className="btn o sm" style={{marginTop: 8}}>Change password</button>{pm && <div className="ok" role="status">✓ {pm}</div>}</form> : <p className="mut">You sign in with Google. Manage your password in your Google account.</p>}
    <button className="li" onClick={async () => { setSm(''); try { await signOutOthers(); setSm('Signed out of other devices.') } catch { setSm('Could not sign out other devices.') } }}><span>Sign out of other devices</span><span>›</span></button>{sm && <div className="mut small" role="status">{sm}</div>}
    <h3 className="h2" style={{fontSize: 14}}>Two-factor authentication</h3><TwoFactor/>
    <h2 className="h2">Help and legal</h2>
    <Link className="li who" to="/help"><span>Help centre and About</span><span>›</span></Link>
    {[['Community Guidelines', 'guidelines'], ['Terms', 'terms'], ['Privacy Policy', 'privacy']].map(([l, d]) => <Link key={d} className="li who" to={`/legal/${d}`}><span>{l}</span><span>›</span></Link>)}
    {p.is_moderator && <Link className="li who" to="/moderation"><span>Moderation queue</span><span>›</span></Link>}
    <div style={{height: 16}}/><button className="btn o" onClick={() => setOut(true)}>Log out</button><Link className="btn o danger" to="/settings/delete">Delete account</Link>
    {out && <ConfirmModal title="Log out of EDURA?" body="You can log back in anytime." confirm="Log out" busy={busy} onConfirm={logout} onCancel={() => setOut(false)}/>}</main>
}
