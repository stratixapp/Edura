import assert from 'node:assert/strict'
import { esc, renderDigest } from './render.ts'
Deno.test('digest escapes user supplied names and caps the list', () => {
  const m = renderDigest('<img src=x onerror=1>', Array.from({ length: 13 }, (_, i) => ({ text: `Item ${i} <b>` })), 'https://edura.test')
  assert.ok(!m.html.includes('<img') && m.html.includes('&lt;img')); assert.ok(m.html.includes('and 3 more')); assert.equal(m.subject, 'You have 13 new notifications on EDURA'); assert.ok(m.text.includes('https://edura.test/settings'))
  assert.equal(renderDigest('A', [{ text: 'x' }], 'https://e').subject, 'You have 1 new notification on EDURA'); assert.equal(esc(`"&'`), '&quot;&amp;&#39;')
})
