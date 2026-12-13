import {useEffect, useState} from 'react'
import {Link, NavLink, Outlet, useLocation} from 'react-router-dom'
import {mySuspension} from '../safety/api'
import {useProfile} from '../profile/ProfileProvider'
import {RightRail} from './RightRail'
import {NavBar} from './NavBar'
import {useMedia} from '../lib/useMedia'
const RAIL_PATHS = ['/', '/groups', '/classes', '/notes', '/saved']
const TITLES: Record<string, string> = {'': 'Today', discover: 'Discover', groups: 'Groups', classes: 'Classes', profile: 'Profile', notes: 'Notes', saved: 'Saved', messages: 'Messages', notifications: 'Notifications', settings: 'Settings', search: 'Search', create: 'Create', post: 'Post', u: 'Profile', legal: 'Legal', moderation: 'Moderation'}
export function AppLayout() {
  const {pathname} = useLocation(); const uid = useProfile().profile!.id; const wide = useMedia('(min-width: 1200px)'); const [online, setOnline] = useState(navigator.onLine); const [susp, setSusp] = useState<{until: string; reason: string | null} | null>(null)
  useEffect(() => { const on = () => setOnline(true), off = () => setOnline(false); window.addEventListener('online', on); window.addEventListener('offline', off); return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) } }, [])
  useEffect(() => { mySuspension(uid).then(setSusp).catch(() => {}) }, [uid])
  useEffect(() => { document.title = `${TITLES[pathname.split('/')[1] ?? ''] ?? 'EDURA'} · EDURA`; document.getElementById('content')?.focus({preventScroll: true}); window.scrollTo(0, 0) }, [pathname])
  return <div className="has-nav"><a className="skip" href="#content">Skip to content</a>
    {!online && <div className="offline" role="status">You are offline. Some actions will not work until you reconnect.</div>}
    {susp && <div className="offline" role="status" style={{background: 'var(--rd)', color: '#fff'}}>Your account is suspended until {new Date(susp.until).toLocaleDateString()}. You can read EDURA but not post, comment or message.{susp.reason ? ` Reason: ${susp.reason}` : ''}</div>}
    <div id="content" tabIndex={-1}><Outlet/></div>
    {wide && RAIL_PATHS.includes(pathname) && <RightRail/>}
    {pathname === '/' && <Link className="fab" to="/create" aria-label="Create a post">+</Link>}
    <NavBar/></div>
}
