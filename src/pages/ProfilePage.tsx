import {useCallback, useEffect, useState, FormEvent} from 'react'
import {Link} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {Avatar, Field} from '../components/ui'
import {useProfile} from '../profile/ProfileProvider'
import type {Cert} from '../profile/types'
import {Counts} from '../components/Counts'
import {shareLink} from '../lib/share'
import {SITE} from '../lib/site'
import {uploadCertificate} from '../lib/upload'
import {LearningStats} from '../components/LearningStats'
import {FeedList} from '../components/FeedList'
import {fetchPosts} from '../feed/api'
export function ProfilePage() {
  const me = useProfile().profile!
  const loader = useCallback((cur?: string) => fetchPosts({tab: 'user', userId: me.id}, me.id, cur), [me.id])
  const [certs, setCerts] = useState<Cert[] | null>(null); const [loadErr, setLoadErr] = useState(false); const [adding, setAdding] = useState(false); const [file, setFile] = useState<File | null>(null)
  const [c, setC] = useState({name: '', organization: '', issued_on: '', credential_id: ''}); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    setLoadErr(false)
    supabase.from('certifications').select('*').eq('user_id', me.id).order('created_at', {ascending: false}).then(({data, error}) => { if (error) setLoadErr(true); else setCerts(data as Cert[]) })
  }, [me.id])
  useEffect(() => { load() }, [load])
  async function add(e: FormEvent) {
    e.preventDefault(); setEr('')
    if (!c.name.trim() || !c.organization.trim()) return setEr('Certificate name and organization are required')
    setBusy(true); let imagePath: string | null = null
    try { if (file) imagePath = await uploadCertificate(me.id, file) } catch (x) { setBusy(false); return setEr(x instanceof Error ? x.message : 'Upload failed. Try again.') }
    const {data, error} = await supabase.from('certifications').insert({user_id: me.id, name: c.name.trim(), organization: c.organization.trim(), issued_on: c.issued_on || null, credential_id: c.credential_id.trim() || null, image_path: imagePath}).select().single()
    setBusy(false)
    if (error) { if (imagePath) await supabase.storage.from('certificates').remove([imagePath]); return setEr('Could not add certificate. Try again.') }
    setCerts(l => [data as Cert, ...(l ?? [])]); setC({name: '', organization: '', issued_on: '', credential_id: ''}); setFile(null); setAdding(false)
  }
  async function del(x: Cert) {
    if (!window.confirm(`Delete "${x.name}"?`)) return
    const {error} = await supabase.from('certifications').delete().eq('id', x.id)
    if (!error && x.image_path) await supabase.storage.from('certificates').remove([x.image_path])
    if (error) setEr('Could not delete. Try again.'); else setCerts(l => (l ?? []).filter(y => y.id !== x.id))
  }
  async function viewCert(x: Cert) {
    const w = window.open('about:blank', '_blank'); if (w) w.opener = null
    try { const {data, error} = await supabase.storage.from('certificates').createSignedUrl(x.image_path!, 120); if (error || !data) throw error; if (w) w.location.href = data.signedUrl; else window.open(data.signedUrl, '_blank', 'noopener') }
    catch { w?.close(); setEr('Could not open the certificate. Try again.') }
  }
  return <main className="page"><Link to="/" className="link">← Home</Link>
    <div className="row" style={{marginTop: 12}}><Avatar name={me.name} url={me.avatar_url} size={76}/><div><h1 style={{margin: 0}}>{me.name}</h1><div className="mut">@{me.username}{me.location ? ` · ${me.location}` : ''}</div></div></div>
    {me.bio && <p>{me.bio}</p>}<Counts userId={me.id}/>
    <Link className="btn o" to="/profile/edit">Edit profile</Link><button className="btn o" onClick={() => shareLink({title: me.name, url: `${SITE}/u/${me.username}`})}>Share profile</button><Link className="btn o" to="/settings">Settings</Link>
    <h2 className="h2">Skills</h2>{me.skills.length ? me.skills.map(s => <span className="chip" key={s}>{s}</span>) : <p className="mut">No skills added yet.</p>}
    <h2 className="h2">Interests</h2>{me.interests.map(s => <span className="chip" key={s}>{s}</span>)}
    {me.learning_goal && <p className="mut">Working toward: {me.learning_goal}</p>}
    <h2 className="h2">My learning</h2><LearningStats/>
    <div className="row spread"><h2 className="h2">Certifications</h2><button className="btn o sm" onClick={() => setAdding(a => !a)}>{adding ? 'Cancel' : '+ Add'}</button></div>
    {adding && <form className="card" onSubmit={add} noValidate>
      <Field label="Certificate name" name="cn" value={c.name} maxLength={120} onChange={e => setC({...c, name: e.target.value})}/>
      <Field label="Organization" name="co" value={c.organization} maxLength={120} onChange={e => setC({...c, organization: e.target.value})}/>
      <Field label="Issue date" name="cd" type="date" value={c.issued_on} onChange={e => setC({...c, issued_on: e.target.value})}/>
      <Field label="Credential ID (optional)" name="ci" value={c.credential_id} maxLength={80} onChange={e => setC({...c, credential_id: e.target.value})}/>
      <div className="field"><label htmlFor="cf">Certificate image or PDF (optional, up to 5 MB)</label><input id="cf" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)}/></div>
      {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save certificate'}</button></form>}
    {loadErr ? <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" onClick={load}>Try again</button></div>
      : certs === null ? <div className="sk"/> : certs.length === 0 ? <p className="mut">No certifications yet. Add your first one.</p>
      : certs.map(x => <div className="card row spread" key={x.id}><div><b>{x.name}</b><div className="mut">{x.organization}{x.issued_on ? ` · ${x.issued_on}` : ''}{x.credential_id ? ` · ID ${x.credential_id}` : ''}</div></div><span>{x.image_path && <button className="link" onClick={() => viewCert(x)} aria-label={`View ${x.name} certificate`}>View</button>}<button className="link" onClick={() => del(x)} aria-label={`Delete ${x.name}`}>Delete</button></span></div>)}
    {!adding && er && <div className="err" role="alert">✕ {er}</div>}
    <h2 className="h2">Posts</h2><FeedList loader={loader} empty={<div className="mt"><b>You have not posted yet.</b>Share a question or a useful note.<div style={{marginTop: 12}}><Link className="btn sm" to="/create">Create post</Link></div></div>}/>
  </main>
}
