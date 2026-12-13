import {RichText} from '../components/RichText'
import {useCallback, useEffect, useRef, useState} from 'react'
import {Link, useParams} from 'react-router-dom'
import {Avatar} from '../components/ui'
import {SafetyMenu} from '../components/SafetyMenu'
import {Reactions} from '../components/Reactions'
import {VoiceRecorder} from '../components/VoiceRecorder'
import {chatInfo, fetchMessages, merge, sendMessage, deleteMessage, markRead, uploadChatFile, signUrls, fetchReactions, setReaction, Msg, ChatInfo, Rx} from '../messaging/api'
import {authors} from '../feed/api'
import {chatFileInfo, fmtSize} from '../lib/upload'
import {useEvent} from '../lib/useEvent'
import {ago} from '../lib/time'
import {useProfile} from '../profile/ProfileProvider'
import type {Author} from '../feed/types'
function MediaPlayer({path, kind, name}: {path: string; kind: 'voice' | 'audio' | 'video'; name?: string | null}) {
  const [u, setU] = useState(''); const [er, setEr] = useState(false)
  if (u) return kind === 'video' ? <video controls autoPlay playsInline preload="metadata" src={u} style={{width: '100%', borderRadius: 10}}/> : <audio controls autoPlay src={u}/>
  const word = kind === 'voice' ? 'voice message' : kind
  return <button className="btn o sm" onClick={async () => { try { setEr(false); setU((await signUrls([path]))[path]) } catch { setEr(true) } }}>{er ? 'Try again' : `Play ${word}${kind !== 'voice' && name ? ': ' + name : ''}`}</button>
}
const label = (m: Msg) => m.deleted_at ? 'Deleted message' : m.body ?? (m.attachment_kind === 'image' ? 'Photo' : m.attachment_kind === 'voice' ? 'Voice message' : m.attachment_kind === 'video' ? 'Video' : m.attachment_kind === 'audio' ? 'Audio' : m.attachment_name ?? 'File')
export function Chat() {
  const {id} = useParams(); const me = useProfile().profile!
  const [info, setInfo] = useState<ChatInfo | null | undefined>(undefined); const [msgs, setMsgs] = useState<Msg[] | null>(null); const [more, setMore] = useState(false); const [fail, setFail] = useState(false)
  const [text, setText] = useState(''); const [reply, setReply] = useState<Msg | null>(null); const [er, setEr] = useState(''); const [busy, setBusy] = useState(''); const [urls, setUrls] = useState<Record<string, string>>({}); const [names, setNames] = useState<Record<string, Author>>({}); const [rx, setRx] = useState<Rx[]>([])
  const fileRef = useRef<HTMLInputElement>(null); const stick = useRef(true); const endRef = useRef<HTMLDivElement>(null)
  const load = useCallback(async () => {
    setFail(false)
    try { const i = await chatInfo(id!); setInfo(i); if (!i) return; const r = await fetchMessages(id!); setMsgs(r.msgs); setMore(r.more); markRead(id!).catch(() => {}) } catch { setFail(true) }
  }, [id])
  useEffect(() => { setInfo(undefined); setMsgs(null); stick.current = true; load() }, [load])
  useEvent('edura-resync', () => { fetchMessages(id!).then(r => setMsgs(l => merge(l ?? [], r.msgs))).catch(() => {}); markRead(id!).catch(() => {}) })
  useEvent('edura-msg', p => {
    const n = p.new as Msg; if (!n || n.conversation_id !== id) return
    if (p.eventType === 'INSERT') { setMsgs(l => l ? merge(l, [n]) : l); if (n.sender_id !== me.id && document.visibilityState === 'visible') { stick.current = window.innerHeight + window.scrollY >= document.body.scrollHeight - 200; markRead(id!).catch(() => {}) } }
    else if (p.eventType === 'UPDATE') setMsgs(l => l && l.map(x => x.id === n.id ? {...x, ...n} : x))
  })
  useEffect(() => {
    if (!msgs || !info) return
    const paths = msgs.filter(m => m.attachment_path && m.attachment_kind === 'image' && !urls[m.attachment_path]).map(m => m.attachment_path!)
    if (paths.length) signUrls(paths).then(r => setUrls(u => ({...u, ...r}))).catch(() => {})
    if (info.kind === 'group') { const ids = [...new Set(msgs.map(m => m.sender_id))].filter(x => x !== me.id && !names[x]); if (ids.length) authors(ids).then(m => setNames(n => ({...n, ...Object.fromEntries(m)}))).catch(() => {}) }
  }, [msgs, info]) // eslint-disable-line
  const sameRx = (a: Rx, b: Rx) => a.message_id === b.message_id && a.user_id === b.user_id && a.kind === b.kind
  useEffect(() => { if (!msgs?.length) return; const ids = msgs.filter(m => !m.id.startsWith('tmp-')).map(m => m.id); fetchReactions(ids).then(fresh => setRx(old => [...old.filter(o => !ids.includes(o.message_id)), ...fresh])).catch(() => {}) }, [msgs?.length]) // eslint-disable-line
  useEvent('edura-resync', () => { const ids = (msgs ?? []).filter(m => !m.id.startsWith('tmp-')).map(m => m.id); fetchReactions(ids).then(fresh => setRx(old => [...old.filter(o => !ids.includes(o.message_id)), ...fresh])).catch(() => {}) })
  useEvent('edura-react', p => {
    if (p.eventType === 'INSERT') { const n = p.new as Rx; if (msgs?.some(m => m.id === n.message_id)) setRx(old => old.some(o => sameRx(o, n)) ? old : [...old, {message_id: n.message_id, user_id: n.user_id, kind: n.kind}]) }
    else if (p.eventType === 'DELETE') { const o = p.old as Rx; setRx(old => old.filter(x => !sameRx(x, o))) }
  })
  useEffect(() => { if (msgs && stick.current) endRef.current?.scrollIntoView({block: 'end'}) }, [msgs])
  async function deliver(m: Msg) {
    try { const real = await sendMessage(m); setMsgs(l => merge((l ?? []).filter(x => x.id !== m.id), [real])) } catch { setMsgs(l => (l ?? []).map(x => x.id === m.id ? {...x, _state: 'failed'} : x)) }
  }
  function send(att?: {path: string; kind: 'image' | 'file' | 'voice' | 'video' | 'audio'; name: string; size: number}) {
    const body = att ? null : text.trim(); if (!att && !body) return
    const m: Msg = {id: 'tmp-' + crypto.randomUUID(), conversation_id: id!, sender_id: me.id, body, reply_to: reply?.id.startsWith('tmp-') ? null : reply?.id ?? null, attachment_path: att?.path ?? null, attachment_kind: att?.kind ?? null, attachment_name: att?.name ?? null, attachment_size: att?.size ?? null, deleted_at: null, created_at: new Date().toISOString(), delivered_at: null, read_at: null, _state: 'sending'}
    stick.current = true; setMsgs(l => merge(l ?? [], [m])); if (!att) setText(''); setReply(null); deliver(m)
  }
  async function attach(f?: File) {
    if (!f) return; setEr('')
    try {
      const i = chatFileInfo(f); if (f.size > 10 * 1024 * 1024) throw new Error('File too large. Max 10 MB.')
      setBusy('Uploading file…'); const path = await uploadChatFile(me.id, f, f.name, i.mime, i.ext)
      send({path, kind: i.kind === 'image' || i.kind === 'video' || i.kind === 'audio' ? i.kind : 'file', name: f.name.slice(0, 200), size: f.size})
    } catch (e) { setEr(e instanceof Error && /Unsupported|large|empty/.test(e.message) ? e.message : 'Upload failed. Try again.') }
    setBusy('')
  }
  async function voice(b: Blob, mime: string, ext: string, secs: number) {
    setEr(''); setBusy('Sending voice message…')
    try { const path = await uploadChatFile(me.id, b, `voice-message.${ext}`, mime, ext); send({path, kind: 'voice', name: `Voice message (${secs}s)`, size: b.size}) } catch { setEr('Could not send the voice message. Try again.') }
    setBusy('')
  }
  async function del(m: Msg) {
    if (!window.confirm('Delete this message for everyone?')) return
    try { await deleteMessage(m.id); setMsgs(l => l && l.map(x => x.id === m.id ? {...x, body: null, attachment_path: null, attachment_kind: null, deleted_at: new Date().toISOString()} : x)) } catch { setEr('Could not delete. Try again.') }
  }
  async function older() {
    if (!msgs?.length) return
    try { const r = await fetchMessages(id!, msgs[0].created_at); stick.current = false; setMsgs(l => merge(l ?? [], r.msgs)); setMore(r.more) } catch { setEr('Could not load earlier messages.') }
  }
  async function toggleReact(mid: string, kind: string) {
    const row: Rx = {message_id: mid, user_id: me.id, kind}; const had = rx.some(o => sameRx(o, row))
    setRx(old => had ? old.filter(o => !sameRx(o, row)) : [...old, row])
    try { await setReaction(mid, me.id, kind, !had) } catch { setRx(old => had ? [...old, row] : old.filter(o => !sameRx(o, row))); setEr('Could not react. Try again.') }
  }
  async function download(m: Msg) { try { const u = (await signUrls([m.attachment_path!]))[m.attachment_path!]; const a = document.createElement('a'); a.href = u; a.download = m.attachment_name ?? 'file'; document.body.appendChild(a); a.click(); a.remove() } catch { setEr('Could not open the file. Try again.') } }
  if (fail) return <main className="page"><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p><button className="btn" onClick={load}>Try again</button></main>
  if (info === undefined) return <main className="page"><div className="sk" style={{height: 120}}/></main>
  if (info === null) return <main className="page"><h1>This conversation is not available.</h1><Link className="btn o" to="/messages">Back to messages</Link></main>
  const dm = info.kind === 'dm'; const title = dm ? info.other?.name ?? 'Chat' : info.group_name ?? 'Group chat'
  const status = (m: Msg) => m._state === 'sending' ? 'Sending…' : m._state === 'failed' ? 'Failed to send' : !dm ? 'Sent' : m.read_at ? 'Read' : m.delivered_at ? 'Delivered' : 'Sent'
  return <div className="chat"><h1 className="sr">{title}</h1><div className="top"><Link to="/messages" className="link" aria-label="Back to messages">←</Link>
    {dm && info.other && <Link to={`/u/${info.other.username}`} className="row who"><Avatar name={title} url={info.other.avatar_url} size={32}/><b>{title}</b></Link>}
    {!dm && <div style={{flex: 1}}><Link to={`/groups/${info.group_id}`} className="who"><b>{title}</b></Link><div className="mut small">Group chat</div></div>}
    {!dm && <Link className="btn o sm" to={`/groups/${info.group_id}/voice`}>Voice room</Link>}</div>
    <div className="page msgs" role="log" aria-live="polite" aria-label="Messages">
      {more && <button className="btn o sm" onClick={older}>Load earlier messages</button>}
      {msgs === null ? <div className="sk" style={{height: 100}}/> : msgs.length === 0 ? <div className="mt"><b>No messages yet.</b>Say hello.</div> : msgs.map(m => { const mine = m.sender_id === me.id; const rep = m.reply_to ? msgs.find(x => x.id === m.reply_to) : null
        return <div key={m.id} className={mine ? 'bub me' : 'bub'}>
          {!mine && !dm && <div className="small"><b>{names[m.sender_id]?.name ?? '…'}</b></div>}
          {m.reply_to && <div className="quote small">{rep ? label(rep) : 'Earlier message'}</div>}
          {m.deleted_at ? <i className="mut">This message was deleted</i> : <>
            {m.attachment_kind === 'image' && m.attachment_path && (urls[m.attachment_path] ? <img className="media" src={urls[m.attachment_path]} alt={m.attachment_name ?? 'Photo'}/> : <div className="sk" style={{height: 120}}/>)}
            {(m.attachment_kind === 'voice' || m.attachment_kind === 'audio' || m.attachment_kind === 'video') && m.attachment_path && <MediaPlayer path={m.attachment_path} kind={m.attachment_kind} name={m.attachment_name}/>}
            {m.attachment_kind === 'file' && <button className="btn o sm" onClick={() => download(m)}>Download {m.attachment_name}{m.attachment_size ? ` (${fmtSize(m.attachment_size)})` : ''}</button>}
            {m.body && <div className="body"><RichText text={m.body}/></div>}</>}
          {!m.deleted_at && !m._state && <Reactions rows={rx.filter(r => r.message_id === m.id)} me={me.id} onToggle={k => toggleReact(m.id, k)}/>}
          <div className="small mut">{ago(m.created_at)}{mine ? ` · ${status(m)}` : ''}
            {m._state === 'failed' && <button className="link" onClick={() => { setMsgs(l => (l ?? []).map(x => x.id === m.id ? {...x, _state: 'sending'} : x)); deliver({...m, _state: 'sending'}) }}>Retry</button>}
            {!m.deleted_at && !m._state && <><button className="link" onClick={() => setReply(m)}>Reply</button>{mine && <button className="link" onClick={() => del(m)}>Delete</button>}{!mine && <SafetyMenu kind="message" targetId={m.id} user={names[m.sender_id] ?? info.other ?? undefined}/>}</>}</div></div> })}
      <div ref={endRef}/></div>
    <div className="composer-bar">{info.can_send === false ? <div className="mut small" role="status">You can't send messages in this conversation.</div> : <>{reply && <div className="row small quote">Replying to: {label(reply)}<button className="link" onClick={() => setReply(null)} aria-label="Cancel reply">×</button></div>}
      {(er || busy) && <div className={er ? 'err small' : 'mut small'} role={er ? 'alert' : 'status'}>{er ? '✕ ' + er : busy}</div>}
      <div className="row"><input ref={fileRef} type="file" hidden accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mp3,.m4a,.ogg" onChange={e => { attach(e.target.files?.[0]); e.target.value = '' }}/>
        <button className="btn o sm" disabled={!!busy} onClick={() => fileRef.current?.click()} aria-label="Attach a photo, video, audio or file">Attach</button><VoiceRecorder onDone={voice} disabled={!!busy}/>
        <input className="in" style={{margin: 0}} value={text} maxLength={2000} placeholder="Message" aria-label="Message" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}/>
        <button className="btn sm" disabled={!text.trim()} onClick={() => send()}>Send</button></div></>}</div></div>
}
