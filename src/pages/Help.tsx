import {useState} from 'react'
import {Link} from 'react-router-dom'
const FAQ: [string, string][] = [
  ['How do I play a YouTube video?', 'Paste the YouTube link in a post or class. A player appears below it. If it does not play, tap Watch on YouTube.'],
  ['How does Proof of Study work?', 'Start a focus session. After 10 minutes or more you can post a verified study card.'],
  ['What is Doubt SOS?', 'Open Study hub, enter a subject and your doubt. People who list that subject are notified.'],
  ['How do I change the wallpaper?', 'Go to Settings, then Wallpaper. Best image size is 1080 × 2400 pixels.'],
  ['Is the subscription paid?', 'No. Subscriber live classes are free right now.'],
  ['How do I report or block someone?', 'Use the menu on their post, comment or profile and choose Report or Block.'],
  ['I forgot my password', 'Google accounts manage the password with Google. For an older email account, open the email login and tap Forgot password.'],
  ['How do I delete my account?', 'Go to Settings, then Delete account.']]
const MAIL = 'stratixapp@gmail.com'
export function Help() {
  const [q, setQ] = useState(''); const list = FAQ.filter(([a, b]) => (a + b).toLowerCase().includes(q.toLowerCase()))
  return <main className="page"><Link to="/settings" className="link">← Settings</Link><h1>Help centre</h1>
    <input className="in" aria-label="Search help" placeholder="Search help" value={q} onChange={e => setQ(e.target.value)}/>
    {list.map(([a, b]) => <details key={a} className="card"><summary><b>{a}</b></summary><p>{b}</p></details>)}
    {!list.length && <p className="mut">No answers found. Send us your question.</p>}
    <h2 className="h2">Contact us</h2><p className="mut">{MAIL}</p>
    <a className="btn" href={`mailto:${MAIL}?subject=EDURA%20help`}>Email support</a><a className="btn o" href={`mailto:${MAIL}?subject=EDURA%20problem%20report`}>Report a problem</a>
    <h2 className="h2">About</h2><p className="mut">EDURA is a study social app by DotEcosystem, Thiruvalla. Version 1.0.</p></main>
}
