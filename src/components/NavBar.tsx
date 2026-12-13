import {useCallback, useEffect, useState} from 'react'
import {inbox} from '../messaging/api'
import {useEvent} from '../lib/useEvent'
import {NavLink} from 'react-router-dom'
import {ThemeToggle} from './ThemeToggle'
const ITEMS = [
  ['/', 'Home', 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  ['/discover', 'Discover', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm4 5l-2.5 5.5L8 16l2.5-5.5z'],
  ['/groups', 'Groups', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 10a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 7m2 3a7 7 0 0 1 4 7'],
  ['/classes', 'Live', 'M3 6h12v12H3zm12 4l6-3v10l-6-3'],
  ['/messages', 'Chats', 'M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5zM8 11h8M8 15h5'],
  ['/profile', 'Profile', 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm-8 9a8 8 0 0 1 16 0']]
export function NavBar() {
  const [unread, setUnread] = useState(0)
  const refresh = useCallback(() => { inbox().then(l => setUnread(l.reduce((a, x) => a + x.c_unread, 0))).catch(() => {}) }, [])
  useEffect(() => { refresh() }, [refresh]); useEvent('edura-msg', refresh); useEvent('edura-resync', refresh)
  return <nav className="nav" aria-label="Main">{ITEMS.map(([to, label, d]) => <NavLink key={to} to={to} end={to === '/'}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d}/></svg><span>{label}</span>{to === '/messages' && unread > 0 && <b className="badge">{unread > 99 ? '99+' : unread}</b>}</NavLink>)}<ThemeToggle/></nav>
}
