import assert from 'node:assert/strict'
import { createHmac, createPublicKey, verify, constants } from 'node:crypto'
import { decodePayload, signHS256, signRS256, b64url } from './jwt.ts'

Deno.test('HS256 token verifies with the same secret and decodes', async () => {
  const jwt = await signHS256({ sub: 'u1', n: 1 }, 'secret')
  const [h, b, sig] = jwt.split('.')
  assert.equal(createHmac('sha256', 'secret').update(`${h}.${b}`).digest('base64url'), sig)
  assert.deepEqual(decodePayload(jwt), { sub: 'u1', n: 1 })
  assert.notEqual(createHmac('sha256', 'other').update(`${h}.${b}`).digest('base64url'), sig)
})
Deno.test('RS256 token verifies with the public key (PKCS8 PEM, as in a Google service account)', async () => {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey))
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der)).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`
  const jwt = await signRS256({ iss: 'svc@x.iam' }, pem); const [h, b, sig] = jwt.split('.')
  const pub = createPublicKey({ key: new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey)), format: 'der', type: 'spki' })
  assert.ok(verify('sha256', Buffer.from(`${h}.${b}`), { key: pub, padding: constants.RSA_PKCS1_PADDING }, Buffer.from(sig, 'base64url')))
})
Deno.test('base64url has no padding or unsafe characters; malformed jwt is rejected', () => {
  assert.equal(b64url(new Uint8Array([251, 255, 254])), '-__-')
  assert.throws(() => decodePayload('nodots'))
})
