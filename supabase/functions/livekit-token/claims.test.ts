import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { decodePayload } from '../_shared/jwt.ts'
import { livekitToken, roomFor } from './claims.ts'

Deno.test('LiveKit token: signed, scoped to one room, expiring', async () => {
  const t = await livekitToken({ apiKey: 'APIkey', apiSecret: 'shh', userId: 'u1', name: 'Anu', groupId: 'g1', canSpeak: true, now: 1_000_000 })
  const [h, b, s] = t.split('.'); assert.equal(createHmac('sha256', 'shh').update(`${h}.${b}`).digest('base64url'), s)
  const c = decodePayload<{ iss: string; sub: string; exp: number; video: Record<string, unknown> }>(t)
  assert.equal(c.iss, 'APIkey'); assert.equal(c.sub, 'u1'); assert.equal(c.exp, 1_003_600); assert.equal(c.video.room, roomFor('g1')); assert.equal(c.video.roomJoin, true); assert.equal(c.video.canPublish, true)
})
Deno.test('suspended users can listen but not speak', async () => {
  const c = decodePayload<{ video: Record<string, unknown> }>(await livekitToken({ apiKey: 'k', apiSecret: 's', userId: 'u', name: 'n', groupId: 'g', canSpeak: false }))
  assert.equal(c.video.canPublish, false); assert.equal(c.video.canSubscribe, true); assert.equal(c.video.canPublishData, false)
})
