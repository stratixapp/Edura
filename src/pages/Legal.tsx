import {Link, useParams} from 'react-router-dom'
const DOCS: Record<string, {title: string; body: string[]; href?: string}> = {
  guidelines: {title: 'Community Guidelines', body: ['EDURA is a place to learn. Be respectful and keep discussions useful.', 'Do not post spam, harassment, hate, or content that is inappropriate for a learning community.', 'Share only material you have the right to share. Do not upload copyrighted books or paid course content without permission.', 'Do not spread misinformation, especially in exam and career guidance.', 'Use Report on any post, comment, note, message or profile. Moderators review reports and may remove content.']},
  terms: {title: 'Terms of Service', body: ['Read the full Terms of Service on its own page.'], href: `${import.meta.env.BASE_URL}terms.html`},
  privacy: {title: 'Privacy Policy', body: ['Read the full Privacy Policy on its own page.'], href: `${import.meta.env.BASE_URL}privacy.html`}}
export function Legal() {
  const d = DOCS[useParams().doc ?? '']
  if (!d) return <main className="page"><h1>Page not found</h1><Link className="btn o" to="/settings">Back to settings</Link></main>
  return <main className="page"><Link to="/settings" className="link">← Settings</Link><h1>{d.title}</h1>{d.body.map((t, i) => <p key={i}>{t}</p>)}{d.href && <a className="btn" href={d.href}>Open {d.title}</a>}</main>
}
