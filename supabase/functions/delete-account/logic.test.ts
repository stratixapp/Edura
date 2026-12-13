import assert from 'node:assert/strict'
import { BUCKETS, cleanReason, isFreshSignIn } from './logic.ts'
Deno.test('re-authentication window is 10 minutes', () => {
  const now = 10_000
  assert.ok(isFreshSignIn(now - 5, now)); assert.ok(isFreshSignIn(now - 600, now)); assert.ok(!isFreshSignIn(now - 601, now)); assert.ok(!isFreshSignIn(0, now)); assert.ok(!isFreshSignIn(now + 3600, now))
})
Deno.test('every storage bucket is purged and reason is bounded', () => {
  assert.deepEqual([...BUCKETS].sort(), ['avatars', 'certificates', 'chat-files', 'notes', 'post-files', 'post-media', 'spark-files']); assert.equal(cleanReason('x'.repeat(500))!.length, 100); assert.equal(cleanReason({}), null)
})
