import {Field} from './ui'
import {EDUCATION} from '../lib/constants'
export type Basic = {name: string; bio: string; location: string; education: string}
export function BasicFields({f, set}: {f: Basic; set: (k: keyof Basic, v: string) => void}) {
  return <>
    <Field label="Full name" name="name" autoComplete="name" value={f.name} maxLength={60} onChange={e => set('name', e.target.value)}/>
    <div className="field"><label htmlFor="bio">Bio</label><textarea id="bio" className="in ta" maxLength={300} value={f.bio} placeholder="What are you learning?" onChange={e => set('bio', e.target.value)}/><div className="mut small">{f.bio.length}/300</div></div>
    <Field label="Location" name="location" value={f.location} maxLength={60} onChange={e => set('location', e.target.value)}/>
    <div className="field"><label htmlFor="education">Education level</label><select id="education" className="in" value={f.education} onChange={e => set('education', e.target.value)}>{EDUCATION.map(x => <option key={x}>{x}</option>)}</select></div></>
}
