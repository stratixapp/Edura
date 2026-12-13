import {FormEvent, useEffect, useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {Section} from '../components/Section'
import {PersonRow} from '../components/PersonRow'
import {GroupItem, NoteItem, PostItem} from '../components/Items'
import {ClassCard} from '../components/ClassCard'
import {useAsync} from '../lib/useAsync'
import {clean, searchPeople, followingSet, trendingTopics} from '../discover/api'
import {searchGroups} from '../groups/api'
import {searchClasses} from '../classes/api'
import {listNotes} from '../notes/api'
import {searchPosts} from '../feed/api'
import {INTERESTS, NOTE_CATEGORIES} from '../lib/constants'
import {useProfile} from '../profile/ProfileProvider'
const FILTERS = ['All', 'People', 'Groups', 'Classes', 'Notes', 'Posts'] as const
type F = typeof FILTERS[number]
const KEY = 'edura.recent'
const loadRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } }
const saveRecent = (l: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* storage unavailable */ } }
export function Search() {
  const me = useProfile().profile!.id; const [sp] = useSearchParams()
  const [q, setQ] = useState(sp.get('q') ?? ''); const [dq, setDq] = useState(q); const [f, setF] = useState<F>('All'); const [recent, setRecent] = useState(loadRecent)
  useEffect(() => { const t = setTimeout(() => setDq(q), 350); return () => clearTimeout(t) }, [q])
  const term = clean(dq); const active = term.length >= 2; const n = f === 'All' ? 5 : 20; const want = (k: F) => f === 'All' || f === k
  const people = useAsync(async () => { if (!active || !want('People')) return []; const l = await searchPeople(term, n); const s = await followingSet(me, l.map(x => x.id)); return l.map(p => ({p, f: s.has(p.id)})) }, [term, f])
  const groups = useAsync(async () => active && want('Groups') ? searchGroups(term, me, n) : [], [term, f])
  const classes = useAsync(async () => active && want('Classes') ? searchClasses(term, me, n) : [], [term, f])
  const notes = useAsync(async () => active && want('Notes') ? (await listNotes({q: term}, me)).notes.slice(0, n) : [], [term, f])
  const posts = useAsync(async () => active && want('Posts') ? searchPosts(term, me, n) : [], [term, f])
  const topics = useAsync(async () => { const t = await trendingTopics(); return t.length ? t : INTERESTS.slice(0, 8) }, [])
  const matched = [...new Set([...INTERESTS, ...NOTE_CATEGORIES])].filter(t => active && t.toLowerCase().includes(term.toLowerCase())).slice(0, 6)
  function remember(t: string) { const c = clean(t); if (c.length < 2) return; const l = [c, ...recent.filter(x => x !== c)].slice(0, 8); setRecent(l); saveRecent(l) }
  function submit(e: FormEvent) { e.preventDefault(); setDq(q); remember(q) }
  const pick = (t: string) => { setQ(t); setDq(t); remember(t) }
  const sections = [people, groups, classes, notes, posts]
  const loading = active && sections.some(s => s.data === null && !s.error); const failed = sections.some(s => s.error)
  const empty = active && !loading && !failed && sections.every(s => (s.data ?? []).length === 0) && matched.length === 0
  return <main className="page"><h1>Search</h1>
    <form onSubmit={submit} role="search"><input className="in" type="search" placeholder="Search people, groups, classes, notes, posts" aria-label="Search EDURA" value={q} onChange={e => setQ(e.target.value)} autoFocus/></form>
    <div role="group" aria-label="Filter results" style={{overflowX: 'auto', whiteSpace: 'nowrap'}}>{FILTERS.map(x => <button key={x} className={f === x ? 'chip on' : 'chip'} aria-pressed={f === x} onClick={() => setF(x)}>{x}</button>)}</div>
    {!active ? <>
      {recent.length > 0 && <section aria-label="Recent searches"><div className="row spread"><h2 className="h2">Recent searches</h2><button className="link" onClick={() => { setRecent([]); saveRecent([]) }}>Clear</button></div>{recent.map(r => <button key={r} className="chip" onClick={() => pick(r)}>{r}</button>)}</section>}
      <Section title="Trending topics" state={topics} render={d => <div>{d.map(t => <button key={t} className="chip" onClick={() => pick(t)}>{t}</button>)}</div>}/></>
    : <div aria-live="polite">
      {failed && <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" style={{marginTop: 8}} onClick={() => sections.forEach(s => s.reload())}>Try again</button></div>}
      {loading && <div className="sk" style={{height: 90, marginTop: 12}}/>}
      {empty && <div className="mt"><b>No results for “{term}”.</b>Try a different keyword or filter.</div>}
      {matched.length > 0 && want('All') && <section aria-label="Topics"><h2 className="h2">Topics</h2>{matched.map(t => <button key={t} className="chip" onClick={() => pick(t)}>{t}</button>)}</section>}
      {(people.data ?? []).length > 0 && <section aria-label="People"><h2 className="h2">People</h2>{people.data!.map(x => <PersonRow key={x.p.id} p={x.p} me={me} following={x.f}/>)}</section>}
      {(groups.data ?? []).length > 0 && <section aria-label="Groups"><h2 className="h2">Groups</h2>{groups.data!.map(g => <GroupItem key={g.id} g={g} me={me}/>)}</section>}
      {(classes.data ?? []).length > 0 && <section aria-label="Classes"><h2 className="h2">Classes</h2>{classes.data!.map(c => <ClassCard key={c.id} c={c}/>)}</section>}
      {(notes.data ?? []).length > 0 && <section aria-label="Notes"><h2 className="h2">Notes</h2>{notes.data!.map(x => <NoteItem key={x.id} n={x} me={me}/>)}</section>}
      {(posts.data ?? []).length > 0 && <section aria-label="Posts"><h2 className="h2">Posts</h2>{posts.data!.map(x => <PostItem key={x.id} p={x} me={me}/>)}</section>}</div>}</main>
}
