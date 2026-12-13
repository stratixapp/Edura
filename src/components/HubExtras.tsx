import {useEffect, useState} from 'react'
import {supabase} from '../lib/supabase'
import type {Post} from '../feed/types'
export function Sos({post, me}: {post: Post; me: string}) {
  const [solved, setSolved] = useState(!!post.sos!.helper); const [list, setList] = useState<{id: string; body: string}[] | null>(null)
  const left = Math.ceil((new Date(post.sos!.until).getTime() - Date.now()) / 60000)
  const open = async () => { const {data} = await supabase.from('comments').select('id,body').eq('post_id', post.id).neq('author_id', me).limit(20); setList(data ?? []) }
  const pick = async (id: string) => { const {error} = await supabase.rpc('solve_doubt', {p_post: post.id, p_comment: id}); if (!error) setSolved(true) }
  return <div className="proof"><div><strong>Doubt SOS: {post.sos!.subject}</strong><span>{solved ? '✓ Solved' : left > 0 ? `${left} min left` : 'Still open for replies'}</span>
    {!solved && post.author_id === me && (list ? (list.length ? list.map(c => <button key={c.id} className="chip" onClick={() => pick(c.id)}>This helped: {c.body.slice(0, 40)}</button>) : <span>No replies yet.</span>) : <button className="chip" onClick={open}>Mark who helped</button>)}</div></div>
}
export function Teach({post}: {post: Post}) {
  const [v, setV] = useState({yes: 0, no: 0})
  const vote = async (clear: boolean | null) => { const {data} = await supabase.rpc('teach_vote', {p_post: post.id, p_clear: clear}); if (data?.[0]) setV(data[0]) }
  useEffect(() => { vote(null) }, [post.id]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="row"><span className="mut small">Teach Back</span><button className="chip" onClick={() => vote(true)}>Got it {v.yes}</button><button className="chip" onClick={() => vote(false)}>Not clear {v.no}</button></div>
}
