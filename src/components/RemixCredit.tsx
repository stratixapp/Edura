import {useEffect, useState} from 'react'
import {supabase} from '../lib/supabase'
import {authors} from '../feed/api'
export function RemixCredit({parent}: {parent: string}) {
  const [t, setT] = useState('Remix of an earlier note')
  useEffect(() => { (async () => {
    const {data} = await supabase.from('notes').select('title,author_id').eq('id', parent).maybeSingle()
    if (!data) return
    const a = (await authors([data.author_id])).get(data.author_id)
    if (a) setT(`Remix of “${data.title}” by ${a.name}`)
  })().catch(() => {}) }, [parent])
  return <div className="mut small">{t}</div>
}
