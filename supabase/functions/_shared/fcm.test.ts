import assert from 'node:assert/strict'
import { accessToken, buildMessage, parseServiceAccount, resetTokenCache, send } from './fcm.ts'

async function fakeAccount() {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey))
  return { project_id: 'edura-test', client_email: 'push@edura-test.iam.gserviceaccount.com', private_key: `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----` }
}
const push = { title: 'EDURA', body: 'Hi', data: { path: '/chat/1', tag: 'm-1' } }

Deno.test('service account must be complete', () => {
  assert.throws(() => parseServiceAccount('{"project_id":"x"}'))
  assert.equal(parseServiceAccount(JSON.stringify({ project_id: 'p', client_email: 'e', private_key: 'k' })).project_id, 'p')
})
Deno.test('access token is requested once and cached; message shape is FCM v1', async () => {
  resetTokenCache(); const sa = await fakeAccount(); let authCalls = 0, last: { url: string; body: string } | null = null
  const f = (async (url: string, init: RequestInit) => {
    if (String(url).includes('oauth2')) { authCalls++; assert.ok(String(init.body).includes('assertion=')); return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 })) }
    last = { url: String(url), body: String(init.body) }; assert.equal((init.headers as Record<string, string>).Authorization, 'Bearer tok'); return new Response('{}', { status: 200 })
  }) as unknown as typeof fetch
  assert.equal(await send(sa, 'device-token', push, f), 'ok'); assert.equal(await send(sa, 'device-token', push, f), 'ok'); assert.equal(authCalls, 1)
  assert.equal(last!.url, 'https://fcm.googleapis.com/v1/projects/edura-test/messages:send')
  const m = JSON.parse(last!.body).message; assert.equal(m.token, 'device-token'); assert.equal(m.notification.title, 'EDURA'); assert.equal(m.data.path, '/chat/1'); assert.equal(m.android.notification.channel_id, 'edura')
  assert.equal(buildMessage('t', push).message.android.priority, 'HIGH')
})
Deno.test('invalid tokens are reported so they can be deleted; other failures are retryable', async () => {
  resetTokenCache(); const sa = await fakeAccount()
  const mk = (status: number, body: string) => (async (url: string) => String(url).includes('oauth2') ? new Response(JSON.stringify({ access_token: 't', expires_in: 3600 })) : new Response(body, { status })) as unknown as typeof fetch
  assert.equal(await send(sa, 'x', push, mk(404, '{"error":{"status":"NOT_FOUND"}}')), 'invalid_token')
  assert.equal(await send(sa, 'x', push, mk(400, '{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}')), 'invalid_token')
  assert.equal(await send(sa, 'x', push, mk(503, 'unavailable')), 'error')
})
