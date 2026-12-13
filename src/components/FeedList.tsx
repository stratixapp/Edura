import {ReactNode, useCallback, useEffect, useState} from 'react'
import {PostCard} from './PostCard'
import {useProfile} from '../profile/ProfileProvider'
import type {Page, Post} from '../feed/types'
const Skel = () => <>{[0, 1, 2].map(i => <div className="card" key={i}><div className="sk" style={{height: 14, width: '40%'}}/><div className="sk" style={{height: 14, marginTop: 10}}/><div className="sk" style={{height: 14, marginTop: 10, width: '80%'}}/></div>)}</>
export function FeedList({loader, empty}: {loader: (cursor?: string) => Promise<Page>; empty: ReactNode}) {
  const me = useProfile().profile!.id
  const [posts, setPosts] = useState<Post[] | null>(null); const [next, setNext] = useState<string | null>(null); const [err, setErr] = useState(false); const [more, setMore] = useState(false)
  const run = useCallback(async (cursor?: string) => {
    setErr(false); setMore(!!cursor)
    try { const p = await loader(cursor); setPosts(l => cursor ? [...(l ?? []), ...p.posts.filter(x => !(l ?? []).some(y => y.id === x.id))] : p.posts); setNext(p.next) } catch { setErr(true) }
    setMore(false)
  }, [loader])
  useEffect(() => { setPosts(null); run() }, [run])
  if (posts === null && !err) return <Skel/>
  if (posts === null) return <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" style={{marginTop: 10}} onClick={() => run()}>Try again</button></div>
  if (!posts.length) return <>{empty}</>
  return <>{posts.map(p => <PostCard key={p.id} post={p} me={me} onUpdate={u => setPosts(l => l && l.map(x => x.id === u.id ? u : x))} onDelete={id => setPosts(l => l && l.filter(x => x.id !== id))}/>)}
    {err && <div className="err" role="alert">✕ Could not load more. <button className="link" onClick={() => run(next ?? undefined)}>Try again</button></div>}
    {next && !err && <button className="btn o" disabled={more} onClick={() => run(next)}>{more ? 'Loading…' : 'Load more'}</button>}</>
}
