// Pure text builders so the wording is unit-tested and matches the in-app notification centre.
export type NotifRow = { kind: string; post_id: string | null; group_id: string | null; class_id: string | null; note_id: string | null; meta: Record<string, unknown> }
const clip = (s: string, n = 120) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
export function describeNotification(n: NotifRow, actor: { name: string; username: string } | null) {
  const who = actor?.name ?? 'Someone'; const name = typeof n.meta?.name === 'string' ? n.meta.name : null
  switch (n.kind) {
    case 'doubt_sos': return { body: `${who} needs help in ${String(n.meta?.subject ?? 'your subject')}`, path: `/post/${n.post_id}` }
    case 'helpful': return { body: `${who} found your post helpful`, path: `/post/${n.post_id}` }
    case 'comment': return { body: `${who} commented on your post`, path: `/post/${n.post_id}` }
    case 'reply': return { body: `${who} replied to your comment`, path: `/post/${n.post_id}` }
    case 'mention': return { body: `${who} mentioned you`, path: `/post/${n.post_id}` }
    case 'follow': return { body: `${who} started following you`, path: `/u/${actor?.username ?? ''}` }
    case 'follow_request': return { body: `${who} wants to follow you`, path: '/notifications' }
    case 'follow_accepted': return { body: `${who} accepted your follow request`, path: `/u/${actor?.username ?? ''}` }
    case 'group_join': return { body: `${who} joined ${name ?? 'your group'}`, path: `/groups/${n.group_id}` }
    case 'class_enroll': return { body: `${who} enrolled in ${name ?? 'your class'}`, path: `/classes/${n.class_id}` }
    case 'class_comment': return { body: `${who} commented on ${name ?? 'your class'}`, path: `/classes/${n.class_id}` }
    case 'class_reminder': return { body: `${name ?? 'Your class'} starts in about 30 minutes`, path: `/classes/${n.class_id}` }
    case 'milestone': return { body: `Your note reached ${String(n.meta?.downloads ?? '')} downloads`, path: '/notes' }
    default: return { body: 'You have a new notification', path: '/notifications' }
  }
}
/** Which notification setting gates each kind (matches notify() in the database). */
export const settingFor = (kind: string): 'notify_mentions' | 'notify_groups' | 'notify_classes' | 'notify_activity' =>
  kind === 'mention' ? 'notify_mentions' : kind === 'group_join' ? 'notify_groups' : kind === 'class_enroll' || kind === 'class_reminder' ? 'notify_classes' : 'notify_activity'
export function describeMessage(m: { body: string | null; attachment_kind: string | null; deleted_at: string | null }) {
  if (m.deleted_at) return null
  return m.body ? clip(m.body, 100) : m.attachment_kind === 'image' ? 'Photo' : m.attachment_kind === 'voice' ? 'Voice message' : m.attachment_kind === 'video' ? 'Video' : m.attachment_kind === 'audio' ? 'Audio' : 'File'
}
