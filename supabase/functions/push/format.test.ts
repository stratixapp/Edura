import assert from 'node:assert/strict'
import { describeMessage, describeNotification, settingFor } from './format.ts'
const row = (kind: string, extra = {}) => ({ kind, post_id: 'p1', group_id: 'g1', class_id: 'c1', note_id: 'n1', meta: {}, ...extra })

Deno.test('notification wording and deep links', () => {
  const a = { name: 'Rahul', username: 'rahul' }
  assert.deepEqual(describeNotification(row('helpful'), a), { body: 'Rahul found your post helpful', path: '/post/p1' })
  assert.deepEqual(describeNotification(row('follow'), a), { body: 'Rahul started following you', path: '/u/rahul' })
  assert.equal(describeNotification(row('follow_request'), a).body, 'Rahul wants to follow you')
  assert.deepEqual(describeNotification(row('group_join', { meta: { name: 'UPSC 2027' } }), a), { body: 'Rahul joined UPSC 2027', path: '/groups/g1' })
  assert.deepEqual(describeNotification(row('class_reminder', { meta: { name: 'Polity' } }), null), { body: 'Polity starts in about 30 minutes', path: '/classes/c1' })
  assert.equal(describeNotification(row('milestone', { meta: { downloads: 1000 } }), null).body, 'Your note reached 1000 downloads')
  assert.equal(describeNotification(row('mystery'), null).path, '/notifications')
})
Deno.test('settings gate matches the database function', () => {
  assert.equal(settingFor('mention'), 'notify_mentions'); assert.equal(settingFor('group_join'), 'notify_groups'); assert.equal(settingFor('class_reminder'), 'notify_classes'); assert.equal(settingFor('helpful'), 'notify_activity')
})
Deno.test('message previews never leak deleted content and are clipped', () => {
  assert.equal(describeMessage({ body: 'secret', attachment_kind: null, deleted_at: '2026-01-01' }), null)
  assert.equal(describeMessage({ body: null, attachment_kind: 'voice', deleted_at: null }), 'Voice message'); assert.equal(describeMessage({ body: null, attachment_kind: 'image', deleted_at: null }), 'Photo')
  assert.equal(describeMessage({ body: null, attachment_kind: 'video', deleted_at: null }), 'Video'); assert.equal(describeMessage({ body: null, attachment_kind: 'audio', deleted_at: null }), 'Audio')
  assert.equal(describeMessage({ body: 'x'.repeat(300), attachment_kind: null, deleted_at: null })!.length, 100)
})
