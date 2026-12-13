import {useCallback, useEffect, useState} from 'react'
import {Link, useLocation, useNavigate, useParams} from 'react-router-dom'
import {Avatar} from '../components/ui'
import {GroupRow} from '../components/GroupRow'
import {FeedList} from '../components/FeedList'
import {NoteList} from '../components/NoteList'
import {listNotes} from '../notes/api'
import {fetchPosts} from '../feed/api'
import {openGroupChat} from '../messaging/api'
import {fetchGroup, fetchMembers, removeMember, setRole, updateGroup} from '../groups/api'
import {useProfile} from '../profile/ProfileProvider'
import {INTERESTS} from '../lib/constants'
import type {Group, Member} from '../groups/types'
function Members({g, me, admin, owner}: {g: Group; me: string; admin: boolean; owner: boolean}) {
  const [ms, setMs] = useState<Member[] | null>(null); const [fail, setFail] = useState(false); const [er, setEr] = useState('')
  const load = useCallback(() => { setFail(false); fetchMembers(g.id).then(setMs).catch(() => setFail(true)) }, [g.id])
  useEffect(() => { load() }, [load])
  async function act(fn: () => Promise<void>) { setEr(''); try { await fn(); load() } catch { setEr('Could not update. Try again.') } }
  if (fail) return <div className="card"><b>Something went wrong.</b><button className="btn o sm" style={{marginTop: 8}} onClick={load}>Try again</button></div>
  if (!ms) return <div className="sk" style={{height: 100}}/>
  return <div>{er && <div className="err" role="alert">✕ {er}</div>}{ms.map(m => <div className="row spread card" key={m.user_id}>
    <Link to={`/u/${m.profile.username}`} className="row who"><Avatar name={m.profile.name} url={m.profile.avatar_url}/><span><b>{m.profile.name}</b><div className="mut small">@{m.profile.username}{m.role !== 'member' ? ` · ${m.role}` : ''}</div></span></Link>
    <span>{owner && m.role !== 'owner' && <button className="link" onClick={() => act(() => setRole(g.id, m.user_id, m.role === 'admin' ? 'member' : 'admin'))}>{m.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>}
      {admin && m.role === 'member' && m.user_id !== me && <button className="link" onClick={() => window.confirm(`Remove ${m.profile.name}?`) && act(() => removeMember(g.id, m.user_id))}>Remove</button>}</span></div>)}</div>
}
function About({g, admin, onSaved}: {g: Group; admin: boolean; onSaved: (g: Group) => void}) {
  const [edit, setEdit] = useState(false); const [n, setN] = useState(g.name); const [d, setD] = useState(g.description); const [c, setC] = useState(g.category); const [er, setEr] = useState(''); const [busy, setBusy] = useState(false)
  async function save() {
    if (n.trim().length < 3) return setEr('Group name needs at least 3 characters'); setBusy(true); setEr('')
    try { await updateGroup(g.id, {name: n.trim(), description: d.trim(), category: c}); onSaved({...g, name: n.trim(), description: d.trim(), category: c}); setEdit(false) }
    catch { setEr('Could not save. The name may already be taken.') }
    setBusy(false)
  }
  if (!edit) return <div><p>{g.description || 'No description yet.'}</p><p className="mut small">Category: {g.category} · Created {new Date(g.created_at).toLocaleDateString()}</p>{admin && <button className="btn o sm" onClick={() => setEdit(true)}>Edit group</button>}</div>
  return <div><label htmlFor="en">Name</label><input id="en" className="in" value={n} maxLength={60} onChange={e => setN(e.target.value)}/>
    <label htmlFor="ed">Description</label><textarea id="ed" className="in ta" value={d} maxLength={500} onChange={e => setD(e.target.value)}/>
    <label htmlFor="ec">Category</label><select id="ec" className="in" value={c} onChange={e => setC(e.target.value)}>{[...new Set(['General', ...INTERESTS, g.category])].map(x => <option key={x}>{x}</option>)}</select>
    {er && <div className="err" role="alert">✕ {er}</div>}<div className="row" style={{marginTop: 12}}><button className="btn sm" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button><button className="btn o sm" onClick={() => setEdit(false)}>Cancel</button></div></div>
}
export function GroupPage() {
  const {id} = useParams(); const me = useProfile().profile!; const posted = (useLocation().state as {posted?: boolean} | null)?.posted; const nav = useNavigate()
  const [g, setG] = useState<Group | null | undefined>(undefined); const [fail, setFail] = useState(false); const [tab, setTab] = useState<'posts' | 'notes' | 'members' | 'about'>('posts')
  const load = useCallback(() => { setFail(false); fetchGroup(id!, me.id).then(setG).catch(() => setFail(true)) }, [id, me.id])
  useEffect(() => { setG(undefined); load() }, [load])
  const loader = useCallback((c?: string) => fetchPosts({tab: 'group', groupId: id!}, me.id, c), [id, me.id])
  const nloader = useCallback((c?: string) => listNotes({groupId: id!}, me.id, c), [id, me.id])
  if (fail) return <main className="page"><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p><button className="btn" onClick={load}>Try again</button></main>
  if (g === undefined) return <main className="page"><div className="sk" style={{height: 120}}/></main>
  if (g === null) return <main className="page"><h1>This group is not available.</h1><Link className="btn o" to="/groups">Back to groups</Link></main>
  const admin = g.role === 'owner' || g.role === 'admin'
  async function openChat() { try { nav(`/chat/${await openGroupChat(g!.id)}`) } catch { window.alert('Could not open the group chat. Try again.') } }
  return <main className="page"><Link to="/groups" className="link">← Groups</Link>
    {posted && <div className="card okb" role="status">✓ Posted successfully</div>}
    <GroupRow g={g} me={me.id} link={false} onChange={setG}/>
    {g.role && <div className="row" style={{marginBottom: 8}}><button className="btn o sm" onClick={openChat}>Group chat</button><Link className="btn o sm" to={`/groups/${g.id}/voice`}>Voice room</Link></div>}
    <div className="tabs" role="group" aria-label="Sections">{(['posts', 'notes', 'members', 'about'] as const).map(t => <button key={t} aria-pressed={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
    {tab === 'posts' && (g.role ? <><Link className="btn sm" to={`/create?group=${g.id}`} style={{marginBottom: 12}}>Post in this group</Link>
      <FeedList loader={loader} empty={<div className="mt"><b>No posts in this group yet.</b>Start the conversation.</div>}/></>
      : <div className="mt"><b>Join this group to see and share posts.</b>Members can post, ask questions and discuss.</div>)}
    {tab === 'notes' && (g.role ? <><Link className="btn sm" to={`/notes/new?group=${g.id}`} style={{marginBottom: 12}}>Upload note</Link><NoteList loader={nloader} empty={<div className="mt"><b>No notes in this group yet.</b>Share study material with members.</div>}/></> : <div className="mt"><b>Join this group to see its notes.</b>Members can upload and download study material.</div>)}
    {tab === 'members' && <Members g={g} me={me.id} admin={admin} owner={g.role === 'owner'}/>}
    {tab === 'about' && <About g={g} admin={admin} onSaved={u => setG({...g, ...u})}/>}</main>
}
