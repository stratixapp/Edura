import {Field} from './ui'
import {EXAMS, STUDY_LANGS, DAILY_MINS, minsLabel} from '../lib/constants'
export type Plan = {exam: string; date: string; lang: string; mins: number; inst: string}
type Src = {exam_target: string | null; exam_date: string | null; study_language: string | null; daily_goal_min: number | null; institution: string | null}
export const planFrom = (p: Src): Plan => ({exam: p.exam_target ?? '', date: p.exam_date ?? '', lang: p.study_language ?? '', mins: p.daily_goal_min ?? 60, inst: p.institution ?? ''})
export const planPatch = (pl: Plan) => ({exam_target: pl.exam || null, exam_date: pl.date || null, study_language: pl.lang || null, daily_goal_min: pl.mins, institution: pl.inst.trim() || null})
function Radio<T extends string | number>({options, value, label, onPick}: {options: readonly T[]; value: T; label?: (x: T) => string; onPick: (x: T) => void}) {
  return <div role="radiogroup">{options.map(x => <button type="button" key={String(x)} role="radio" aria-checked={value === x} className={value === x ? 'chip on' : 'chip'} onClick={() => onPick(x)}>{label ? label(x) : String(x)}</button>)}</div>
}
export function StudyPlanFields({plan, set}: {plan: Plan; set: (f: (s: Plan) => Plan) => void}) {
  return <>
    <h2 className="h2">What are you preparing for?</h2><Radio options={EXAMS} value={plan.exam} onPick={x => set(s => ({...s, exam: x}))}/>
    <div className="field"><label htmlFor="xd">Exam date (optional)</label><input id="xd" type="date" className="in" min={new Date().toISOString().slice(0, 10)} value={plan.date} onChange={e => set(s => ({...s, date: e.target.value}))}/></div>
    <h2 className="h2">Study language</h2><Radio options={STUDY_LANGS} value={plan.lang} onPick={x => set(s => ({...s, lang: x}))}/>
    <h2 className="h2">Daily study goal</h2><Radio options={DAILY_MINS} value={plan.mins} label={minsLabel} onPick={x => set(s => ({...s, mins: x}))}/>
    <Field label="School / college / institute (optional)" name="inst" maxLength={80} value={plan.inst} onChange={e => set(s => ({...s, inst: e.target.value}))}/>
  </>
}
