import {useCallback, useEffect, useRef, useState} from 'react'
import {Link, useParams} from 'react-router-dom'
import {Participant, Room, RoomEvent, Track} from 'livekit-client'
import {supabase} from '../lib/supabase'
import {Avatar} from '../components/ui'
import {fetchGroup} from '../groups/api'
import {useProfile} from '../profile/ProfileProvider'
import type {Group} from '../groups/types'
type P = {id: string; name: string; speaking: boolean; muted: boolean; hand: boolean; me: boolean}
const EVENTS = [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.ActiveSpeakersChanged, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.ParticipantAttributesChanged, RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished]
async function tokenError(error: unknown): Promise<string> {
  let code = ''; try { code = (await (error as {context?: Response}).context?.json())?.error?.code ?? '' } catch { /* not a JSON error */ }
  if (code === 'not_configured') return 'Voice rooms are not switched on yet. The server needs its LiveKit keys.'
  if (code === 'not_a_member') return 'Join this group to enter its voice room.'
  return 'Could not connect to the voice room. Check your connection and try again.'
}
export function VoiceRoom() {
  const {id} = useParams(); const me = useProfile().profile!
  const [g, setG] = useState<Group | null | undefined>(undefined); const [fail, setFail] = useState(false); const [phase, setPhase] = useState<'idle' | 'connecting' | 'live'>('idle'); const [er, setEr] = useState(''); const [parts, setParts] = useState<P[]>([]); const [muted, setMuted] = useState(true); const [hand, setHand] = useState(false); const [canSpeak, setCanSpeak] = useState(true)
  const room = useRef<Room | null>(null); const audio = useRef<HTMLDivElement>(null)
  useEffect(() => { fetchGroup(id!, me.id).then(setG).catch(() => setFail(true)) }, [id, me.id])
  useEffect(() => () => { room.current?.disconnect() }, [])
  const snapshot = useCallback(() => {
    const r = room.current; if (!r) return
    const all: Participant[] = [r.localParticipant, ...r.remoteParticipants.values()]
    setParts(all.map(p => ({id: p.identity, name: p.name || 'Member', speaking: p.isSpeaking, muted: !p.isMicrophoneEnabled, hand: p.attributes?.hand === '1', me: p.isLocal})))
  }, [])
  async function join() {
    if (!g) return; setPhase('connecting'); setEr('')
    const {data, error} = await supabase.functions.invoke('livekit-token', {body: {group_id: g.id}})
    if (error || !data?.token) { setEr(await tokenError(error)); setPhase('idle'); return }
    const r = new Room({adaptiveStream: true, dynacast: true}); room.current = r
    r.on(RoomEvent.TrackSubscribed, t => { if (t.kind === Track.Kind.Audio) audio.current?.appendChild(t.attach()) })
    r.on(RoomEvent.TrackUnsubscribed, t => { t.detach().forEach(el => el.remove()) })
    EVENTS.forEach(ev => r.on(ev, snapshot))
    r.on(RoomEvent.Disconnected, () => { setPhase('idle'); setParts([]); room.current = null })
    try { await r.connect(data.url, data.token); await r.startAudio() } catch { setEr('Could not connect to the voice room. Check your connection and try again.'); setPhase('idle'); r.disconnect(); return }
    setCanSpeak(data.canSpeak !== false); setMuted(true); setHand(false); setPhase('live'); snapshot()
  }
  async function toggleMute() {
    const r = room.current; if (!r) return; setEr('')
    try { await r.localParticipant.setMicrophoneEnabled(muted); setMuted(!muted) } catch { setEr('Could not use the microphone. Allow microphone access and try again.') }
    snapshot()
  }
  async function toggleHand() { try { await room.current?.localParticipant.setAttributes({hand: hand ? '0' : '1'}); setHand(!hand) } catch { setEr('Could not update. Try again.') } snapshot() }
  if (fail) return <main className="page"><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p></main>
  if (g === undefined) return <main className="page"><div className="sk" style={{height: 120}}/></main>
  if (g === null || !g.role) return <main className="page"><Link to="/groups" className="link">← Groups</Link><h1>Voice room</h1><div className="mt"><b>Join this group to enter its voice room.</b>Voice rooms are for group members.</div>{g && <Link className="btn" to={`/groups/${g.id}`}>Open group</Link>}</main>
  return <main className="page"><Link to={`/groups/${g.id}`} className="link">← {g.name}</Link><h1>{g.name} voice room</h1>
    <p className="mut">You join muted. Tap Unmute to speak, and use Raise hand to ask for a turn.</p>
    {er && <div className="card err" role="alert">✕ {er}</div>}
    {phase === 'live' && <><p className="mut" aria-live="polite">{parts.length} {parts.length === 1 ? 'participant' : 'participants'}</p>
      {parts.map(p => <div className={p.speaking ? 'card row speaking' : 'card row'} key={p.id}><Avatar name={p.name} size={34}/><div style={{flex: 1}}><b>{p.name}{p.me ? ' (you)' : ''}</b></div><span className="mut small">{p.speaking ? 'Speaking · ' : ''}{p.muted ? 'Muted' : 'Unmuted'}{p.hand ? ' · Hand raised' : ''}</span></div>)}</>}
    <div ref={audio} aria-hidden="true"/>
    {phase !== 'live' ? <button className="btn" disabled={phase === 'connecting'} onClick={join}>{phase === 'connecting' ? 'Connecting…' : 'Join'}</button>
      : <div className="row" style={{flexWrap: 'wrap'}}>{canSpeak ? <button className="btn o sm" aria-pressed={!muted} onClick={toggleMute}>{muted ? 'Unmute' : 'Mute'}</button> : <span className="mut small">Your account is read-only, so you can listen but not speak.</span>}
        <button className="btn o sm" aria-pressed={hand} onClick={toggleHand}>{hand ? 'Lower hand' : 'Raise hand'}</button><button className="btn d sm" onClick={() => room.current?.disconnect()}>Leave</button></div>}</main>
}
