import {useState} from 'react'
import {GroupRow} from './GroupRow'
import {NoteCard} from './NoteCard'
import {PostCard} from './PostCard'
import type {Group} from '../groups/types'
import type {Note} from '../notes/types'
import type {Post} from '../feed/types'
export function GroupItem({g, me}: {g: Group; me: string}) { const [x, setX] = useState(g); return <GroupRow g={x} me={me} onChange={setX}/> }
export function NoteItem({n, me}: {n: Note; me: string}) { const [x, setX] = useState(n); const [gone, setGone] = useState(false); return gone ? null : <NoteCard n={x} me={me} onUpdate={setX} onDelete={() => setGone(true)}/> }
export function PostItem({p, me}: {p: Post; me: string}) { const [x, setX] = useState(p); const [gone, setGone] = useState(false); return gone ? null : <PostCard post={x} me={me} onUpdate={setX} onDelete={() => setGone(true)}/> }
