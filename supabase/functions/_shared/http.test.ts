import assert from 'node:assert/strict'
import { corsHeaders, HttpError, readJson, serve } from './http.ts'
import { ConfigError } from './env.ts'
import { timingSafeEqual } from './auth.ts'

Deno.test('CORS only echoes allowed origins', () => {
  const list = ['https://app.edura.test', 'capacitor://localhost']
  assert.equal(corsHeaders('https://app.edura.test', list)['Access-Control-Allow-Origin'], 'https://app.edura.test')
  assert.equal(corsHeaders('https://evil.test', list)['Access-Control-Allow-Origin'], undefined)
  assert.equal(corsHeaders(null, list)['Access-Control-Allow-Origin'], undefined); assert.equal(corsHeaders('x', list)['Vary'], 'Origin')
})
Deno.test('serve(): preflight, method check, structured errors, no leaks', async () => {
  const h = serve('t', async (req) => { const b = await readJson<{ a?: string }>(req); if (b.a === 'http') throw new HttpError(403, 'nope'); if (b.a === 'cfg') throw new ConfigError('X'); if (b.a === 'boom') throw new Error('database password is hunter2'); return { ok: true } })
  const post = (a: string) => h(new Request('https://x/f', { method: 'POST', body: JSON.stringify({ a }) }))
  assert.equal((await h(new Request('https://x/f', { method: 'OPTIONS' }))).status, 204)
  assert.equal((await h(new Request('https://x/f', { method: 'GET' }))).status, 405)
  assert.deepEqual(await (await post('ok')).json(), { ok: true })
  const r403 = await post('http'); assert.equal(r403.status, 403); assert.equal((await r403.json()).error.code, 'nope')
  const r503 = await post('cfg'); assert.equal(r503.status, 503); assert.equal((await r503.json()).error.code, 'not_configured')
  const r500 = await post('boom'); const t = await r500.text(); assert.equal(r500.status, 500); assert.ok(!t.includes('hunter2'), 'internal error text must not reach the client')
  assert.equal((await h(new Request('https://x/f', { method: 'POST', body: '{bad' }))).status, 400)
})
Deno.test('readJson rejects oversized bodies; timingSafeEqual', async () => {
  await assert.rejects(readJson(new Request('https://x', { method: 'POST', body: 'x'.repeat(20000) })), (e: unknown) => e instanceof HttpError && e.status === 413)
  assert.ok(timingSafeEqual('abc', 'abc')); assert.ok(!timingSafeEqual('abc', 'abd')); assert.ok(!timingSafeEqual('abc', 'abcd')); assert.ok(!timingSafeEqual('', 'a'))
})
