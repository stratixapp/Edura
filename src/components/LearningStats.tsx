import {useCallback, useEffect, useState} from 'react'
import {getStats, Stats} from '../learning/api'
export function LearningStats() {
  const [s, setS] = useState<Stats | null>(null); const [fail, setFail] = useState(false)
  const load = useCallback(() => { setFail(false); getStats().then(setS).catch(() => setFail(true)) }, [])
  useEffect(() => { load() }, [load])
  if (fail) return <div className="card"><b>Could not load your learning stats.</b><button className="btn o sm" style={{marginTop: 8}} onClick={load}>Try again</button></div>
  if (!s) return <div className="sk" style={{height: 90}}/>
  const cells: [string, string][] = [['Classes completed', String(s.classes_completed)], ['Notes saved', String(s.notes_saved)], ['Questions answered', String(s.questions_answered)], ['Study streak', `${s.streak_days} ${s.streak_days === 1 ? 'day' : 'days'}`], ['Learning hours', (s.learning_seconds / 3600).toFixed(1)]]
  const ach: [string, boolean][] = [['7 day streak', s.streak_days >= 7], ['30 day streak', s.streak_days >= 30], ['First class completed', s.classes_completed >= 1], ['100 notes read', s.notes_read >= 100], ['500 questions answered', s.questions_answered >= 500]]
  return <><div className="stats">{cells.map(([l, v]) => <div className="card stat" key={l}><b>{v}</b><div className="mut small">{l}</div></div>)}</div>
    <div>{ach.map(([l, e]) => <span key={l} className={e ? 'chip on' : 'chip'}>{l}{e ? '' : ' · locked'}</span>)}</div></>
}
