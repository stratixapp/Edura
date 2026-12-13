import {Sos, Teach} from './HubExtras'
import {PostMedia} from './PostMedia'
import {RichText} from './RichText'
import {useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {Avatar} from './ui'
import {SafetyMenu} from './SafetyMenu'
import {shareLink} from '../lib/share'
import {SITE} from '../lib/site'
import {unhidePost} from '../safety/api'
import {ago} from '../lib/time'
import {mediaUrl, toggleHelpful, toggleSave, answerQuestion, editPost, deletePost} from '../feed/api'
import type {Post} from '../feed/types'
export function PostCard({post, me, onUpdate, onDelete}: {post: Post; me: string; onUpdate: (p: Post) => void; onDelete: (id: string) => void}) {
  const lock = useRef(false); const [editing, setEditing] = useState(false); const [text, setText] = useState(post.content); const [pick, setPick] = useState<number | null>(null)
  const [er, setEr] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const mine = post.author_id === me; const [hidden, setHidden] = useState(false)
  async function guarded(fn: () => Promise<void>, msg = 'Could not complete that. Try again.') {
    if (lock.current) return; lock.current = true; setEr('')
    try { await fn() } catch { setEr(msg) } lock.current = false
  }
  const helpful = () => guarded(async () => {
    const prev = post; onUpdate({...post, helped: !post.helped, helpful_count: post.helpful_count + (post.helped ? -1 : 1)})
    try { await toggleHelpful(prev, me) } catch (e) { onUpdate(prev); throw e }
  })
  const save = () => guarded(async () => {
    const prev = post; onUpdate({...post, saved: !post.saved, save_count: post.save_count + (post.saved ? -1 : 1)})
    try { await toggleSave(prev, me) } catch (e) { onUpdate(prev); throw e }
  })
  const submit = () => guarded(async () => { setBusy(true); try { onUpdate({...post, answer: await answerQuestion(post.id, pick!)}) } finally { setBusy(false) } })
  const saveEdit = () => guarded(async () => {
    const t = text.trim(); if (!t) { setEr('Post cannot be empty'); return }
    await editPost(post.id, t); onUpdate({...post, content: t, edited_at: new Date().toISOString()}); setEditing(false)
  }, 'Could not save your edit. Try again.')
  const del = () => guarded(async () => { if (!window.confirm('Delete this post? This cannot be undone.')) return; await deletePost(post); onDelete(post.id) }, 'Could not delete. Try again.')
  async function share() {
    const r = await shareLink({title: 'EDURA post', url: `${SITE}/post/${post.id}`})
    setNote(r === 'copied' ? 'Link copied' : r === 'failed' ? 'Could not share. Try again.' : ''); setTimeout(() => setNote(''), 2500)
  }
  const a = post.answer
  if (hidden) return <div className="card mut">Post hidden. <button className="link" onClick={() => unhidePost(me, post.id).then(() => setHidden(false)).catch(() => setEr('Could not undo. Try again.'))}>Undo</button></div>
  return <article className="card post">
    <div className="row"><Link to={`/u/${post.author.username}`}><Avatar name={post.author.name} url={post.author.avatar_url}/></Link>
      <div style={{flex: 1}}><Link to={`/u/${post.author.username}`} className="who"><b>{post.author.name}</b></Link><div className="mut small">@{post.author.username} · {ago(post.created_at)}{post.edited_at ? ' · edited' : ''}{post.visibility === 'followers' ? ' · Followers' : ''}{post.group && <> · in <Link to={`/groups/${post.group.id}`}>{post.group.name}</Link></>}</div></div>
      {mine && !editing && <><button className="link" onClick={() => { setText(post.content); setEditing(true) }} disabled={post.type === 'question'} aria-label="Edit post">Edit</button><button className="link" onClick={del} aria-label="Delete post">Delete</button></>}{!mine && <SafetyMenu kind="post" targetId={post.id} user={post.author} onHide={() => setHidden(true)}/>}</div>
    {post.status !== 'active' && <div className="err small" role="status">{post.status === 'removed' ? 'Removed by moderators.' : 'Hidden by moderators.'} Only you can see this.</div>}
    {post.proof && <div className="proof"><b>{post.proof.minutes}<small> min</small></b><div><strong>{post.proof.subject}</strong><span>✓ Verified study session</span></div></div>}
    {post.sos && <Sos post={post} me={me}/>}
    {editing ? <div><textarea className="in ta" value={text} maxLength={2000} onChange={e => setText(e.target.value)} aria-label="Edit post text"/><div className="row"><button className="btn sm" onClick={saveEdit}>Save</button><button className="btn o sm" onClick={() => setEditing(false)}>Cancel</button></div></div>
      : <div className="body"><RichText text={post.content}/></div>}
    {post.media?.length > 0 && <PostMedia items={post.media}/>}
    {post.type === 'image' && post.media_path && <img className="media" src={mediaUrl(post.media_path)} alt="Attached by author" loading="lazy"/>}
    {post.type === 'question' && post.options && <div role="radiogroup" aria-label="Answer options">
      {post.options.map((o, i) => { const good = a && i === a.correct; const bad = a && a.choice === i && i !== a.correct
        return <button key={i} role="radio" aria-checked={a ? a.choice === i : pick === i} disabled={!!a} className={'opt' + (pick === i && !a ? ' sel' : '') + (good ? ' good' : '') + (bad ? ' bad' : '')} onClick={() => setPick(i)}>{'ABCD'[i]}. {o}{good ? ' — ✓ Correct answer' : ''}{bad ? ' — ✕ Your answer' : ''}</button> })}
      {!a && <button className="btn sm" disabled={pick === null || busy} onClick={submit}>{busy ? 'Checking…' : 'Submit answer'}</button>}
      {a && <p className="mut small" role="status">{a.choice === a.correct ? 'Well done, that is correct.' : 'Not quite. The correct answer is marked above.'}</p>}</div>}
    {post.teach && <Teach post={post}/>}
    <div className="act"><button aria-pressed={post.helped} className={post.helped ? 'on' : ''} onClick={helpful}>Helpful {post.helpful_count}</button>
      <Link to={`/post/${post.id}`}>Comment {post.comment_count}</Link>
      <button aria-pressed={post.saved} className={post.saved ? 'on' : ''} onClick={save}>{post.saved ? 'Saved' : 'Save'}</button><button onClick={share}>Share</button></div>
    {(er || note) && <div className={er ? 'err' : 'mut small'} role={er ? 'alert' : 'status'}>{er ? '✕ ' + er : note}</div>}
  </article>
}
