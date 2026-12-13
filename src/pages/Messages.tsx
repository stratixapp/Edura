import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {Avatar} from '../components/ui'
import {inbox, InboxItem} from '../messaging/api'
import {useEvent} from '../lib/useEvent'
import {ago} from '../lib/time'
export function Messages() {
  const [items, setItems] = useState<InboxItem[] | null>(null); const [fail, setFail] = useState(false); const [q, setQ] = useState(''); const [tab, setTab] = useState<'All' | 'Unread' | 'Groups'>('All')
  const load = useCallback(() => { setFail(false); inbox().then(setItems).catch(() => setFail(true)) }, [])
  useEffect(() => { load() }, [load])
  useEvent('edura-msg', load); useEvent('edura-resync', load)
  const name = (i: InboxItem) => i.c_kind === 'group' ? i.c_group_name ?? 'Group chat' : i.o_name ?? 'Unknown'
  const list = (items ?? []).filter(i => name(i).toLowerCase().includes(q.trim().toLowerCase()) && (tab === 'All' || (tab === 'Unread' ? i.c_unread > 0 : i.c_kind === 'group')))
  return <main className="page inbox"><div className="row spread"><h1>Chats</h1><Link className="btn sm" to="/search">New chat</Link></div><input className="in" placeholder="Search conversations" aria-label="Search conversations" value={q} onChange={e => setQ(e.target.value)}/>
    <div className="row">{(['All', 'Unread', 'Groups'] as const).map(t => <button key={t} className={tab === t ? 'chip on' : 'chip'} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    {fail ? <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" onClick={load}>Try again</button></div>
      : !items ? <div className="sk" style={{height: 120}}/> : list.length === 0 ? <div className="mt"><b>{q ? 'No matching conversations.' : 'No messages yet.'}</b>{q ? '' : 'Open a profile and tap Message, or open a group chat.'}{!q && <div style={{marginTop: 12}}><Link className="btn sm" to="/groups">Browse groups</Link></div>}</div>
      : list.map(i => <Link key={i.c_id} to={`/chat/${i.c_id}`} className={i.c_unread ? 'thread row who new' : 'thread row who'} aria-label={`${name(i)}${i.c_unread ? `, ${i.c_unread} unread` : ''}`}>
        <Avatar name={name(i)} url={i.c_kind === 'dm' ? i.o_avatar : null}/><div style={{flex: 1, minWidth: 0}}><div className="row spread"><b>{name(i)}</b><span className="mut small">{i.c_last_at ? ago(i.c_last_at) : ''}</span></div>
          <div className="mut small trunc">{i.c_kind === 'group' ? 'Group chat · ' : ''}{i.c_preview ?? 'No messages yet'}</div></div>{i.c_unread > 0 && <span className="badge">{i.c_unread > 99 ? '99+' : i.c_unread}</span>}</Link>)}</main>
}
