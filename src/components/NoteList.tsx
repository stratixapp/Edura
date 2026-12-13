import {ReactNode, useCallback, useEffect, useState} from 'react'
import {NoteCard} from './NoteCard'
import {useProfile} from '../profile/ProfileProvider'
import type {Note, NotePage} from '../notes/types'
export function NoteList({loader, empty}: {loader: (cursor?: string) => Promise<NotePage>; empty: ReactNode}) {
  const me = useProfile().profile!.id
  const [items, setItems] = useState<Note[] | null>(null); const [next, setNext] = useState<string | null>(null); const [err, setErr] = useState(false); const [more, setMore] = useState(false)
  const run = useCallback(async (cursor?: string) => {
    setErr(false); setMore(!!cursor)
    try { const p = await loader(cursor); setItems(l => cursor ? [...(l ?? []), ...p.notes.filter(x => !(l ?? []).some(y => y.id === x.id))] : p.notes); setNext(p.next) } catch { setErr(true) }
    setMore(false)
  }, [loader])
  useEffect(() => { setItems(null); run() }, [run])
  if (items === null && !err) return <div className="sk" style={{height: 120}}/>
  if (items === null) return <div className="card"><b>Something went wrong.</b><div className="mut">Check your connection and try again.</div><button className="btn o sm" style={{marginTop: 10}} onClick={() => run()}>Try again</button></div>
  if (!items.length) return <>{empty}</>
  return <><div className="cards-grid">{items.map(n => <NoteCard key={n.id} n={n} me={me} onUpdate={u => setItems(l => l && l.map(x => x.id === u.id ? u : x))} onDelete={id => setItems(l => l && l.filter(x => x.id !== id))}/>)}</div>
    {err && <div className="err" role="alert">✕ Could not load more. <button className="link" onClick={() => run(next ?? undefined)}>Try again</button></div>}
    {next && !err && <button className="btn o" disabled={more} onClick={() => run(next)}>{more ? 'Loading…' : 'Load more'}</button>}</>
}
