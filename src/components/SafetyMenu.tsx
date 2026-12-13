import {useState} from 'react'
import {Modal} from './ConfirmModal'
import {useProfile} from '../profile/ProfileProvider'
import {REPORT_REASONS, reportContent, hidePost, blockUser, muteUser, Target} from '../safety/api'
type U = {id: string; name: string; username: string}
export function SafetyMenu({kind, targetId, user, onHide}: {kind: Target; targetId: string; user?: U; onHide?: () => void}) {
  const me = useProfile().profile!.id; const [open, setOpen] = useState(false); const [dlg, setDlg] = useState(false); const [msg, setMsg] = useState('')
  const [reason, setReason] = useState(''); const [details, setDetails] = useState(''); const [sent, setSent] = useState(false); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  async function act(fn: () => Promise<void>, ok: string, hide = false) { setOpen(false); setMsg(''); try { await fn(); setMsg(ok); if (hide) onHide?.() } catch { setMsg('Could not complete that. Try again.') } }
  async function submit() {
    if (!reason) return setEr('Choose a reason'); setBusy(true); setEr('')
    try { await reportContent(kind, targetId, reason, details.trim()); setSent(true) } catch (e) { setEr(e instanceof Error && /limit/.test(e.message) ? e.message : 'Could not send your report. Try again.') }
    setBusy(false)
  }
  function close() { setDlg(false); setSent(false); setReason(''); setDetails(''); setEr('') }
  const item = 'link menuitem'
  return <span className="menu" onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
    <button className="link" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} aria-label="More options">More</button>
    {open && <div className="dropdown" role="menu">
      <button role="menuitem" className={item} onClick={() => { setOpen(false); setDlg(true) }}>Report</button>
      {kind === 'post' && onHide && <button role="menuitem" className={item} onClick={() => act(() => hidePost(me, targetId), 'Post hidden.', true)}>Hide post</button>}
      {user && <button role="menuitem" className={item} onClick={() => window.confirm(`Mute @${user.username}? You will stop seeing their posts in your feeds.`) && act(() => muteUser(me, user.id), `Muted @${user.username}.`, kind === 'post')}>Mute @{user.username}</button>}
      {user && <button role="menuitem" className={item} onClick={() => window.confirm(`Block @${user.username}? Neither of you will see the other's content or be able to message each other.`) && act(() => blockUser(user.id), `Blocked @${user.username}.`, kind === 'post')}>Block @{user.username}</button>}</div>}
    {msg && <span className="mut small" role="status"> {msg}</span>}
    {dlg && <Modal title={sent ? 'Thanks for reporting' : 'Report'} onClose={close}>{sent ? <><p className="mut">Our moderators will review this. You can also mute or block the author.</p><button className="btn" onClick={close}>Done</button></> : <>
      <fieldset style={{border: 0, padding: 0, margin: 0}}><legend className="mut small">Why are you reporting this?</legend>
        {REPORT_REASONS.map(r => <label key={r} className="row" style={{fontWeight: 400, minHeight: 40}}><input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)}/>{r}</label>)}</fieldset>
      <label htmlFor="rd">Details (optional)</label><textarea id="rd" className="in ta" maxLength={1000} value={details} onChange={e => setDetails(e.target.value)}/>
      {er && <div className="err" role="alert">✕ {er}</div>}<div className="row" style={{marginTop: 12}}><button className="btn o" onClick={close}>Cancel</button><button className="btn" disabled={busy} onClick={submit}>{busy ? 'Sending…' : 'Submit report'}</button></div></>}</Modal>}</span>
}
