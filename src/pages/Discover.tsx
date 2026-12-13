import {Link} from 'react-router-dom'
import {Section} from '../components/Section'
import {PersonRow} from '../components/PersonRow'
import {GroupItem, NoteItem} from '../components/Items'
import {ClassCard} from '../components/ClassCard'
import {useAsync} from '../lib/useAsync'
import {suggestedPeople, creators, followingSet, trendingTopics} from '../discover/api'
import {listGroups} from '../groups/api'
import {listClasses, status} from '../classes/api'
import {popularNotes} from '../notes/api'
import {INTERESTS} from '../lib/constants'
import {useProfile} from '../profile/ProfileProvider'
export function Discover() {
  const me = useProfile().profile!.id
  const people = useAsync(() => suggestedPeople(6), [me])
  const makers = useAsync(async () => { const l = await creators(me); const s = await followingSet(me, l.map(x => x.id)); return l.map(p => ({p, f: s.has(p.id)})) }, [me])
  const groups = useAsync(async () => (await listGroups(me)).filter(g => !g.role).slice(0, 4), [me])
  const classes = useAsync(async () => (await listClasses(me)).filter(c => status(c) === 'recorded').sort((a, b) => b.student_count - a.student_count).slice(0, 3), [me])
  const notes = useAsync(() => popularNotes(me), [me])
  const topics = useAsync(async () => { const t = await trendingTopics(); return t.length ? t : INTERESTS.slice(0, 8) }, [])
  return <main className="page"><h1>Discover</h1><Link className="in row mut" to="/search" style={{textDecoration: 'none'}}>Search people, groups, notes…</Link>
    <Section title="Trending topics" state={topics} render={d => <div>{d.map(t => <Link key={t} className="chip" to={`/search?q=${encodeURIComponent(t)}`}>{t}</Link>)}</div>}/>
    <Section title="Suggested students" state={people} empty="No suggestions yet. Add more interests to your profile." render={d => <>{d.map(p => <PersonRow key={p.id} p={p} me={me} following={false}/>)}</>}/>
    <Section title="Popular communities" state={groups} empty="You have joined every group. Create a new one." render={d => <>{d.map(g => <GroupItem key={g.id} g={g} me={me}/>)}</>}/>
    <Section title="Trending classes" state={classes} empty="No recorded classes yet." render={d => <>{d.map(c => <ClassCard key={c.id} c={c}/>)}</>}/>
    <Section title="Popular notes" state={notes} empty="No notes yet. Upload the first one." render={d => <>{d.map(n => <NoteItem key={n.id} n={n} me={me}/>)}</>}/>
    <Section title="Educational creators" state={makers} empty="No instructors yet." render={d => <>{d.map(x => <PersonRow key={x.p.id} p={x.p} me={me} following={x.f}/>)}</>}/></main>
}
