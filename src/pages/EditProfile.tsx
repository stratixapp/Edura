import {useState} from 'react'
import {Link, useNavigate} from 'react-router-dom'
import {Shell} from '../components/ui'
import {Chips, SkillsEditor} from '../components/Chips'
import {AvatarPicker} from '../components/AvatarPicker'
import {BasicFields, Basic} from '../components/BasicFields'
import {useProfile} from '../profile/ProfileProvider'
import {INTERESTS, EDUCATION} from '../lib/constants'
import {StudyPlanFields, Plan, planFrom, planPatch} from '../components/StudyPlanFields'
export function EditProfile() {
  const {profile, update} = useProfile(); const p = profile!; const nav = useNavigate()
  const [f, setF] = useState<Basic>({name: p.name, bio: p.bio ?? '', location: p.location ?? '', education: p.education ?? EDUCATION[1]})
  const [plan, setPlan] = useState<Plan>(planFrom(p)); const [interests, setInterests] = useState(p.interests); const [skills, setSkills] = useState(p.skills); const [busy, setBusy] = useState(false); const [er, setEr] = useState('')
  async function save() {
    if (!f.name.trim()) return setEr('Name is required')
    setBusy(true); setEr('')
    const e = await update({name: f.name.trim(), bio: f.bio.trim() || null, location: f.location.trim() || null, education: f.education, interests, skills, ...planPatch(plan)})
    setBusy(false); if (e) setEr('Could not save. Try again.'); else nav('/profile')
  }
  return <Shell title="Edit profile"><Link to="/profile" className="link">← Cancel</Link>
    <AvatarPicker uid={p.id} name={f.name || p.name} url={p.avatar_url} onChange={async u => { const e = await update({avatar_url: u}); if (e) throw new Error('Could not save your photo.') }}/>
    <BasicFields f={f} set={(k, v) => setF(s => ({...s, [k]: v}))}/>
    <h2 className="h2">Interests</h2><Chips options={INTERESTS} value={interests} onChange={setInterests}/>
    <h2 className="h2">Skills</h2><SkillsEditor value={skills} onChange={setSkills}/>
    <StudyPlanFields plan={plan} set={setPlan}/>
    {er && <div className="err" role="alert">✕ {er}</div>}<button className="btn" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></Shell>
}
