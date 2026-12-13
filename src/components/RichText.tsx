import {YouTube} from './YouTube'
import {Fragment} from 'react'
const URL_RE = /(https?:\/\/[^\s<>"']+)/g
export function ytId(raw: string): string | null {
  try {
    const u = new URL(raw), h = u.hostname.replace(/^(www|m)\./, ''); let id: string | null = null
    if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0]
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') id = u.pathname === '/watch' ? u.searchParams.get('v') : (u.pathname.match(/^\/(embed|live|shorts)\/([\w-]+)/)?.[2] ?? null)
    return id && /^[\w-]{11}$/.test(id) ? id : null
  } catch { return null }
}
/** Plain text with tappable links. The first YouTube link also shows an inline player. */
export function RichText({text}: {text: string}) {
  const ids: string[] = []
  const nodes = text.split(URL_RE).map((p, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>
    const m = p.match(/[.,;:!?)\]]+$/), url = m ? p.slice(0, -m[0].length) : p, tail = m ? m[0] : ''
    const id = ytId(url); if (id && !ids.length) ids.push(id)
    return <Fragment key={i}><a href={url} target="_blank" rel="noopener noreferrer nofollow">{url}</a>{tail}</Fragment>
  })
  return <>{nodes}{ids[0] && <YouTube id={ids[0]}/>}</>
}
