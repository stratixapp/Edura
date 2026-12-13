import {Link} from 'react-router-dom'
import {status, Cls} from '../classes/api'
export function ClassCard({c}: {c: Cls}) {
  const st = status(c); const pct = c.enroll ? (c.enroll.completed ? 100 : c.duration_min ? Math.min(99, Math.round(c.enroll.progress_seconds / (c.duration_min * 60) * 100)) : 0) : 0
  const when = c.scheduled_at ? new Date(c.scheduled_at).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'}) : 'On demand'
  return <article className="card"><div className="thumb"><span>{st === 'live' ? '● LIVE' : st === 'upcoming' ? 'Upcoming' : c.enroll?.completed ? '✓ Completed' : 'Recorded'}</span></div>
    <b>{c.title}</b><div className="mut small">{c.instructor_name} · {c.duration_min ? `${c.duration_min} min` : 'Duration TBA'} · {c.student_count.toLocaleString()} students · {when}</div>
    {c.enroll && <div className="bar" style={{marginTop: 8}} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{width: pct + '%'}}/></div>}
    <Link className="btn sm" style={{marginTop: 10}} to={`/classes/${c.id}`}>{st === 'live' ? 'Join live class' : st === 'upcoming' ? 'View details' : c.enroll ? 'Continue' : 'Watch'}</Link></article>
}
