import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {unreadNotifCount} from '../notifications/api'
import {useEvent} from '../lib/useEvent'
import {ThemeToggle} from './ThemeToggle'
export function HeaderLinks() {
  const [n, setN] = useState(0)
  const refresh = useCallback(() => { unreadNotifCount().then(setN).catch(() => {}) }, [])
  useEffect(() => { refresh() }, [refresh])
  useEvent('edura-notif', refresh); useEvent('edura-resync', refresh)
  const b = (c: number) => c > 0 ? <span className="badge" aria-hidden="true">{c > 99 ? '99+' : c}</span> : null
  return <div className="row" style={{gap: 4}}>
    <ThemeToggle className="hl-theme"/><Link className="hl" to="/search">Search</Link>
    <Link className="hl" to="/notifications" aria-label={n ? `Notifications, ${n} unread` : 'Notifications'}>Alerts{b(n)}</Link></div>
}
