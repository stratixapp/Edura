import {useCallback, useEffect, useState} from 'react'
import {Link} from 'react-router-dom'
import {useProfile} from '../profile/ProfileProvider'
import {studySummary, Summary} from '../study/api'
import {FocusTimer} from './FocusTimer'
const daysTo = (iso: string) => { const [y, m, d] = iso.split('-').map(Number), t = new Date(); return Math.round((new Date(y, m - 1, d).getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 86400000) }
export function TodayPanel() {
  const p = useProfile().profile!; const [s, setS] = useState<Summary | null>(null); const [open, setOpen] = useState(false)
  const load = useCallback(() => { studySummary().then(setS).catch(() => {}) }, [])
  useEffect(() => { load() }, [load])
  const goal = p.daily_goal_min ?? 60, mins = s?.today_minutes ?? 0, pct = Math.min(1, mins / goal), C = 2 * Math.PI * 34, week = s?.last7 ?? [0, 0, 0, 0, 0, 0, 0], max = Math.max(goal, ...week)
  const left = p.exam_date ? daysTo(p.exam_date) : null, exam = p.exam_target && p.exam_target !== 'Not preparing for an exam' ? p.exam_target : null
  return <section className="today" aria-label="Your study day">
    <div className="exam">{!exam ? <Link to="/profile/edit">Set your exam goal</Link> : left === null ? <span>Preparing for <b>{exam}</b>. <Link to="/profile/edit">Add exam date</Link></span>
      : left > 0 ? <span><b>{left}</b> {left === 1 ? 'day' : 'days'} to <b>{exam}</b></span> : left === 0 ? <b>{exam} is today. All the best!</b> : <span>{exam} date has passed. <Link to="/profile/edit">Update it</Link></span>}</div>
    <div className="row" style={{gap: 16}}>
      <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${mins} of ${goal} minutes studied today`}><circle cx="42" cy="42" r="34" fill="none" stroke="var(--bd)" strokeWidth="8"/>
        <circle cx="42" cy="42" r="34" fill="none" stroke="var(--blb)" strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 42 42)"/>
        <text x="42" y="47" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--ink)">{Math.round(pct * 100)}%</text></svg>
      <div style={{flex: 1}}><div><b>{mins}</b> / {goal} min today</div><div className="mut">{s && s.streak > 0 ? `🔥 ${s.streak}-day streak` : 'Study 10 minutes to start a streak'}</div>
        <div className="wk" role="img" aria-label="Minutes studied in the last 7 days">{week.map((v, k) => <i key={k} style={{height: Math.max(4, Math.round(v / max * 34))}}/>)}</div></div>
    </div>
    <button className="btn" onClick={() => setOpen(true)}>Start a focus session</button>
    {open && <FocusTimer onClose={saved => { setOpen(false); if (saved) load() }}/>}
  </section>
}
