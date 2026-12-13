import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {Avatar} from '../components/ui'
import {listNotifications, markAllRead, Notif} from '../notifications/api'
import {respondFollowRequest} from '../safety/api'
import {useEvent} from '../lib/useEvent'
import {ago} from '../lib/time'
const TABS: [string, string[] | null][] = [['All', null], ['Mentions', ['mention']], ['Groups', ['group_join']], ['Classes', ['class_enroll', 'class_reminder', 'class_comment']]]
function describe(n: Notif): {text: string; to: string} {
  const who = n.actor?.name ?? 'Someone'; const name = typeof n.meta.name === 'string' ? n.meta.name : null
  switch (n.kind) {
    case 'doubt_sos': return {text: `${who} needs help in ${String(n.meta.subject ?? 'your subject')}`, to: `/post/${n.post_id}`}
    case 'helpful': return {text: `${who} found your post helpful`, to: `/post/${n.post_id}`}
    case 'comment': return {text: `${who} commented on your post`, to: `/post/${n.post_id}`}
    case 'reply': return {text: `${who} replied to your comment`, to: `/post/${n.post_id}`}
    case 'mention': return {text: `${who} mentioned you`, to: `/post/${n.post_id}`}
    case 'follow': return {text: `${who} started following you`, to: `/u/${n.actor?.username ?? ''}`}
    case 'follow_request': return {text: `${who} wants to follow you`, to: `/u/${n.actor?.username ?? ''}`}
    case 'follow_accepted': return {text: `${who} accepted your follow request`, to: `/u/${n.actor?.username ?? ''}`}
    case 'group_join': return {text: `${who} joined ${name ?? 'your group'}`, to: `/groups/${n.group_id}`}
    case 'class_enroll': return {text: `${who} enrolled in ${name ?? 'your class'}`, to: `/classes/${n.class_id}`}
    case 'class_comment': return {text: `${who} commented on ${name ?? 'your class'}`, to: `/classes/${n.class_id}`}
    case 'class_reminder': return {text: `${name ?? 'Your class'} starts in about 30 minutes`, to: `/classes/${n.class_id}`}
    default: return {text: `Your note reached ${String(n.meta.downloads ?? '')} downloads`, to: '/notes'}
  }
}
function Item({n}: {n: Notif}) {
  const d = describe(n); const [res, setRes] = useState<'' | 'accepted' | 'declined'>(''); const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  const inner = <><Avatar name={n.actor?.name ?? 'E'} url={n.actor?.avatar_url} size={34}/><div style={{flex: 1}}>{d.text}<div className="mut small">{ago(n.created_at)}{n.read_at ? '' : ' · New'}</div></div></>
  if (n.kind !== 'follow_request' || !n.actor) return <Link to={d.to} className={n.read_at ? 'card row who' : 'card row who unread'}>{inner}</Link>
  async function act(accept: boolean) { setBusy(true); setEr(''); try { await respondFollowRequest(n.actor!.id, accept); setRes(accept ? 'accepted' : 'declined') } catch { setEr('That request is no longer available.') } setBusy(false) }
  return <div className={n.read_at ? 'card' : 'card unread'}><div className="row">{inner}</div>
    {res ? <p className="mut small" role="status" style={{margin: '8px 0 0'}}>{res === 'accepted' ? 'Request accepted.' : 'Request declined.'}</p>
      : <div className="row" style={{marginTop: 8}}><button className="btn sm" disabled={busy} onClick={() => act(true)}>Accept</button><button className="btn o sm" disabled={busy} onClick={() => act(false)}>Decline</button></div>}{er && <div className="err" role="alert">✕ {er}</div>}</div>
}
export function Notifications() {
  const [tab, setTab] = useState(0); const [items, setItems] = useState<Notif[] | null>(null); const [next, setNext] = useState<string | null>(null); const [fail, setFail] = useState(false); const [more, setMore] = useState(false)
  const run = useCallback(async (cursor?: string) => {
    setFail(false); setMore(!!cursor)
    try { const r = await listNotifications(TABS[tab][1], cursor); setItems(l => cursor ? [...(l ?? []), ...r.items] : r.items); setNext(r.next); if (!cursor) markAllRead().catch(() => {}) } catch { setFail(true) }
    setMore(false)
  }, [tab])
  useEffect(() => { setItems(null); run() }, [run])
  useEvent('edura-notif', () => run()); useEvent('edura-resync', () => run())
  return <main className="page"><h1>Notifications</h1>
    <div className="tabs" role="group" aria-label="Sections">{TABS.map(([l], i) => <button key={l} aria-pressed={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>{l}</button>)}</div>
    {fail && !items ? <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" onClick={() => run()}>Try again</button></div>
      : !items ? <div className="sk" style={{height: 120}}/> : items.length === 0 ? <div className="mt"><b>No notifications.</b>Activity on your posts, groups and classes shows up here.</div>
      : <>{items.map(n => <Item key={n.id} n={n}/>)}{next && <button className="btn o" disabled={more} onClick={() => run(next)}>{more ? 'Loading…' : 'Load more'}</button>}</>}</main>
}
