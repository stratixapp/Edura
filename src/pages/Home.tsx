import {useCallback, useEffect, useState} from 'react'
import {Link, useLocation} from 'react-router-dom'
import {Avatar} from '../components/ui'
import {HeaderLinks} from '../components/HeaderLinks'
import {FeedList} from '../components/FeedList'
import {SparkBar} from '../components/SparkBar'
import {TodayPanel} from '../components/TodayPanel'
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
import {fetchPosts} from '../feed/api'
import {useProfile} from '../profile/ProfileProvider'
type Tab = 'for-you' | 'following' | 'groups'
const TABS: [Tab, string][] = [['for-you', 'For You'], ['following', 'Following'], ['groups', 'Groups']]
export function Home() {
  const p = useProfile().profile!; const loc = useLocation(); const [tab, setTab] = useState<Tab>('for-you')
  const posted = (loc.state as {posted?: boolean} | null)?.posted
  useEffect(() => { if (posted) window.history.replaceState({}, '') }, [posted])
  const loader = useCallback((c?: string) => fetchPosts({tab}, p.id, c), [tab, p.id])
  const empty = tab === 'following' ? <div className="mt"><b>Nothing from people you follow yet.</b>Follow students and creators to see their posts here.</div>
    : tab === 'groups' ? <div className="mt"><b>No group posts yet.</b>Join a community to see posts here.<div style={{marginTop: 12}}><Link className="btn sm" to="/groups">Browse groups</Link></div></div>
    : <div className="mt"><b>No posts yet.</b>Be the first to share something useful.<div style={{marginTop: 12}}><Link className="btn sm" to="/create">Create post</Link></div></div>
  return <main className="page"><div className="row spread"><b className="logo" style={{margin: 0}}>EDURA</b><div className="row"><HeaderLinks/><Link to="/profile" aria-label="Your profile"><Avatar name={p.name} url={p.avatar_url}/></Link></div></div>
    <h1 style={{marginTop: 20}}>{greet()}, {p.name.split(' ')[0]}</h1><p className="mut">Here is your study day.</p><TodayPanel/>
    <div className="row" style={{margin: '4px 0 8px'}}><Link className="chip on" to="/hub">Study hub</Link><Link className="chip" to="/notes">Notes library</Link><Link className="chip" to="/saved">Saved</Link></div>
    <SparkBar/>
    {posted && <div className="card okb" role="status">✓ Posted successfully</div>}
    <Link to="/create" className="card row composer"><Avatar name={p.name} url={p.avatar_url}/><span className="mut">Share what you learned today</span></Link>
    <div className="tabs" role="group" aria-label="Sections">{TABS.map(([t, l]) => <button key={t} aria-pressed={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{l}</button>)}</div>
    <FeedList key={tab} loader={loader} empty={empty}/></main>
}
