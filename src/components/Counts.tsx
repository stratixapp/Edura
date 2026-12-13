import {useEffect, useState} from 'react'
import {supabase} from '../lib/supabase'
export function Counts({userId, refreshKey = 0}: {userId: string; refreshKey?: number}) {
  const [c, setC] = useState<{f: number; g: number} | null>(null)
  useEffect(() => {
    const q = (col: string) => supabase.from('follows').select('*', {count: 'exact', head: true}).eq(col, userId)
    Promise.all([q('followee_id'), q('follower_id')]).then(([a, b]) => setC({f: a.count ?? 0, g: b.count ?? 0}))
  }, [userId, refreshKey])
  return <div className="row mut" style={{margin: '8px 0'}}><span><b>{c ? c.f : '–'}</b> followers</span><span><b>{c ? c.g : '–'}</b> following</span></div>
}
