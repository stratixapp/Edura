import {supabase} from '../lib/supabase'
import {useEffect, useState} from 'react'
import {Link, useNavigate, useSearchParams} from 'react-router-dom'
import {Field} from '../components/ui'
import {createNote} from '../notes/api'
import {listGroups} from '../groups/api'
import {noteFileInfo, fmtSize} from '../lib/upload'
import {NOTE_CATEGORIES} from '../lib/constants'
import {useProfile} from '../profile/ProfileProvider'
import type {Group} from '../groups/types'
export function UploadNote() {
  const me = useProfile().profile!; const nav = useNavigate(); const pre = useSearchParams()[0].get('group')
  const [file, setFile] = useState<File | null>(null); const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [cat, setCat] = useState('Other'); const [subject, setSubject] = useState(''); const [tags, setTags] = useState('')
  const [gid, setGid] = useState(pre ?? ''); const [groups, setGroups] = useState<Group[]>([]); const [pct, setPct] = useState<number | null>(null); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { listGroups(me.id).then(l => setGroups(l.filter(g => g.role))).catch(() => {}) }, [me.id])
  function pick(f?: File) {
    setEr(''); if (!f) return setFile(null)
    try { noteFileInfo(f); setFile(f); if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 120)) } catch (e) { setFile(null); setEr(e instanceof Error ? e.message : 'Unsupported file.') }
  }
  async function submit() {
    setEr(''); if (!file) return setEr('Choose a file to upload'); if (title.trim().length < 3) return setEr('Title needs at least 3 characters')
    if (gid && !groups.some(g => g.id === gid)) return setEr('You can only share to groups you have joined')
    setBusy(true); setPct(0)
    try {
      await createNote({uid: me.id, file, title: title.trim(), description: desc.trim(), category: cat, subject: subject.trim(), tags: tags.split(',').map(t => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean).slice(0, 8), groupId: gid || undefined, onProgress: setPct})
      const from = new URLSearchParams(location.search).get('from'); if (from) await supabase.rpc('link_remix', {p_parent: from})
      nav(gid ? `/groups/${gid}` : '/notes', {replace: true, state: {posted: true}})
    } catch { setEr('Upload failed. Check your connection and try again.'); setBusy(false); setPct(null) }
  }
  return <main className="page"><Link to="/notes" className="link">← Cancel</Link><h1>Upload note</h1>
    <div className="field"><label htmlFor="file">File (PDF, DOC, DOCX, PPT, PPTX or image, up to 20 MB)</label><input id="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp" disabled={busy} onChange={e => pick(e.target.files?.[0])}/>{file && <div className="mut small">{file.name} · {fmtSize(file.size)}</div>}</div>
    <Field label="Title" name="title" value={title} maxLength={120} onChange={e => setTitle(e.target.value)}/>
    <div className="field"><label htmlFor="desc">Description</label><textarea id="desc" className="in ta" maxLength={1000} value={desc} onChange={e => setDesc(e.target.value)}/></div>
    <div className="field"><label htmlFor="cat">Category</label><select id="cat" className="in" value={cat} onChange={e => setCat(e.target.value)}>{NOTE_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></div>
    <Field label="Subject (optional)" name="subject" value={subject} maxLength={60} onChange={e => setSubject(e.target.value)}/>
    <Field label="Tags (comma separated, up to 8)" name="tags" value={tags} onChange={e => setTags(e.target.value)}/>
    <div className="field"><label htmlFor="grp">Share with</label><select id="grp" className="in" value={gid} onChange={e => setGid(e.target.value)}><option value="">Everyone</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name} (members only)</option>)}</select></div>
    {pct !== null && <><div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{width: pct + '%'}}/></div><p className="mut small" role="status">Uploading… {pct}%</p></>}
    {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" onClick={submit} disabled={busy}>{busy ? 'Uploading…' : 'Upload and publish'}</button></main>
}
