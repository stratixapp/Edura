import {useEffect} from 'react'
import {Outlet, useNavigate} from 'react-router-dom'
import {supabase} from '../lib/supabase'
import {emit} from '../lib/useEvent'
import {markDelivered} from '../messaging/api'
import {registerPush} from '../native/push'
import {useProfile} from '../profile/ProfileProvider'
// one Realtime connection for the whole signed-in app; pages listen via window events
export function RealtimeLayout() {
  const uid = useProfile().profile!.id; const nav = useNavigate()
  useEffect(() => { registerPush(p => nav(p)) }, [uid]) // eslint-disable-line
  useEffect(() => {
    let was = false; let t: number | undefined
    const mark = () => { clearTimeout(t); t = window.setTimeout(() => { markDelivered().catch(() => {}) }, 300) }
    const ch = supabase.channel(`app:${uid}`)
      .on('postgres_changes', {event: '*', schema: 'public', table: 'messages'}, p => { emit('edura-msg', p); if (p.eventType === 'INSERT' && (p.new as {sender_id?: string}).sender_id !== uid) mark() })
      .on('postgres_changes', {event: '*', schema: 'public', table: 'message_reactions'}, p => emit('edura-react', p))
      .on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}`}, p => emit('edura-notif', p))
      .subscribe(s => { if (s === 'SUBSCRIBED') { if (was) emit('edura-resync'); was = true; mark() } })
    return () => { clearTimeout(t); supabase.removeChannel(ch) }
  }, [uid])
  return <Outlet/>
}
