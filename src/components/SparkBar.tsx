import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {Avatar} from './ui'
import {SparkViewer} from './SparkViewer'
import {fetchBar, BarItem} from '../spark/api'
import {useProfile} from '../profile/ProfileProvider'
export function SparkBar() {
  const me = useProfile().profile!; const [items, setItems] = useState<BarItem[]>([]); const [open, setOpen] = useState<BarItem | null>(null)
  const load = useCallback(() => { fetchBar().then(setItems).catch(() => {}) }, [])
  useEffect(() => { load() }, [load])
  const mine = items.find(i => i.author_id === me.id)
  const others = items.filter(i => i.author_id !== me.id).sort((a, b) => Number(b.unseen) - Number(a.unseen) || b.latest_at.localeCompare(a.latest_at))
  const tile = (i: BarItem, label: string) => <button key={i.author_id} className={i.unseen ? 'spk new' : 'spk'} onClick={() => setOpen(i)} aria-label={`${label}${i.unseen ? ', new' : ''}`}>
    <span className="ring"><Avatar name={i.name} url={i.avatar_url} size={54}/></span><span className="lbl">{label}</span></button>
  return <section className="sparks" aria-label="Sparks">
    <Link to="/spark/new" className="spk add" aria-label="Add a Spark, disappears in 24 hours"><span className="ring"><span className="plus">+</span></span><span className="lbl">Add Spark</span></Link>
    {mine && tile(mine, 'Your Spark')}{others.map(i => tile(i, i.name.split(' ')[0]))}
    {open && <SparkViewer item={open} onClose={() => { setOpen(null); load() }}/>}
  </section>
}
