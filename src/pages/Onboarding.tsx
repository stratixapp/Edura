import {useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {Shell} from '../components/ui'
import {Chips, SkillsEditor} from '../components/Chips'
import {Communities} from '../components/Communities'
import {AvatarPicker} from '../components/AvatarPicker'
import {BasicFields, Basic} from '../components/BasicFields'
import {useProfile} from '../profile/ProfileProvider'
import {INTERESTS, GOALS, EDUCATION} from '../lib/constants'
import {StudyPlanFields, Plan, planFrom, planPatch} from '../components/StudyPlanFields'
const TITLES = ['Set up your profile', 'What do you want to learn?', 'Your skills and goal', 'Your study plan', 'Communities you may like']
export function Onboarding() {
  const {profile, update} = useProfile(); const p = profile!; const nav = useNavigate(); const [step, setStep] = useState(0)
  const [f, setF] = useState<Basic>({name: p.name, bio: p.bio ?? '', location: p.location ?? '', education: p.education ?? EDUCATION[1]})
  const [interests, setInterests] = useState(p.interests); const [skills, setSkills] = useState(p.skills); const [goal, setGoal] = useState(p.learning_goal ?? '')
  const [plan, setPlan] = useState<Plan>(planFrom(p))
  const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  async function next() {
    setEr('')
    if (step === 0 && !f.name.trim()) return setEr('Name is required')
    if (step === 1 && interests.length === 0) return setEr('Pick at least one interest')
    if (step === 3 && !plan.exam) return setEr('Pick what you are preparing for')
    if (step === 3 && !plan.lang) return setEr('Pick your study language')
    setBusy(true)
    const e = await update(step === 0 ? {name: f.name.trim(), bio: f.bio.trim() || null, location: f.location.trim() || null, education: f.education}
      : step === 1 ? {interests} : step === 2 ? {skills, learning_goal: goal || null}
      : step === 3 ? planPatch(plan) : {onboarded: true})
    setBusy(false)
    if (e) return setEr('Could not save. Check your connection and try again.')
    if (step < 4) setStep(step + 1); else nav('/', {replace: true})
  }
  return <Shell title={TITLES[step]} sub={`Step ${step + 1} of 5`}>
    <div className="bar"><i style={{width: (step + 1) * 20 + '%'}}/></div>
    {step === 0 && <><AvatarPicker uid={p.id} name={f.name || p.name} url={p.avatar_url} onChange={async u => { const e = await update({avatar_url: u}); if (e) throw new Error('Could not save your photo.') }}/><BasicFields f={f} set={(k, v) => setF(s => ({...s, [k]: v}))}/></>}
    {step === 1 && <div style={{marginTop: 16}}><Chips options={INTERESTS} value={interests} onChange={setInterests}/></div>}
    {step === 2 && <><h2 className="h2">Skills</h2><SkillsEditor value={skills} onChange={setSkills}/><h2 className="h2">What are you working toward?</h2>
      <div role="radiogroup">{GOALS.map(g => <button type="button" key={g} role="radio" aria-checked={goal === g} className={goal === g ? 'chip on' : 'chip'} onClick={() => setGoal(g)}>{g}</button>)}</div></>}
    {step === 3 && <StudyPlanFields plan={plan} set={setPlan}/>}
    {step === 4 && <Communities interests={interests} me={p.id}/>}
    {er && <div className="err" role="alert">✕ {er}</div>}
    <button className="btn" onClick={next} disabled={busy}>{busy ? 'Saving…' : step === 4 ? 'Start learning' : 'Continue'}</button>
    {step > 0 && <p className="center2"><button className="link" onClick={() => setStep(step - 1)}>Back</button></p>}
  </Shell>
}
