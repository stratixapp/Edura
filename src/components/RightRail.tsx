import {Link} from 'react-router-dom'
import {Section} from './Section'
import {PersonRow} from './PersonRow'
import {GroupItem} from './Items'
import {useAsync} from '../lib/useAsync'
import {suggestedPeople, trendingTopics} from '../discover/api'
import {listGroups} from '../groups/api'
import {INTERESTS} from '../lib/constants'
import {useProfile} from '../profile/ProfileProvider'
/** Computer-only panel beside the feed: people, groups and topics worth a look. */
export function RightRail() {
  const me = useProfile().profile!.id
  const people = useAsync(() => suggestedPeople(4), [me]); const groups = useAsync(async () => (await listGroups(me)).filter(g => !g.role).slice(0, 3), [me])
  const topics = useAsync(async () => { const t = await trendingTopics(); return t.length ? t : INTERESTS.slice(0, 6) }, [])
  return <aside className="rail" aria-label="Suggestions">
    <Section title="People to follow" state={people} empty="No suggestions yet." render={d => <>{d.map(p => <PersonRow key={p.id} p={p} me={me} following={false}/>)}</>}/>
    <Section title="Groups to join" state={groups} empty="You have joined every group." render={d => <>{d.map(g => <GroupItem key={g.id} g={g} me={me}/>)}</>}/>
    <Section title="Trending topics" state={topics} render={d => <div>{d.map(t => <Link key={t} className="chip" to={`/search?q=${encodeURIComponent(t)}`}>{t}</Link>)}</div>}/>
  </aside>
}
