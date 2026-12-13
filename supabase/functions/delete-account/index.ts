// Permanently deletes the signed-in user: storage files first, then the Auth user (every table cascades from it).
import { adminClient, requireUser } from '../_shared/auth.ts'
import { HttpError, readJson, serve } from '../_shared/http.ts'
import { BUCKETS, cleanReason, isFreshSignIn } from './logic.ts'

Deno.serve(serve('delete-account', async (req) => {
  const { user, iat, client } = await requireUser(req)
  const body = await readJson<{ confirm?: string; reason?: unknown }>(req)
  if (body.confirm !== 'DELETE') throw new HttpError(400, 'confirmation_required', 'Send confirm: "DELETE".')
  if (!isFreshSignIn(iat)) throw new HttpError(403, 'reauth_required', 'Please sign in again before deleting your account.')
  // users with two-factor enabled must have an aal2 session (a fresh authenticator code), not just a password
  const { data: mfaOk, error: mfaErr } = await client.rpc('mfa_ok')
  if (mfaErr) throw mfaErr
  if (mfaOk === false) throw new HttpError(403, 'mfa_required', 'Confirm with your authentication code first.')
  const db = adminClient()
  for (const bucket of BUCKETS) await purge(db, bucket, user.id)
  const { error: logErr } = await db.from('account_deletions').insert({ reason: cleanReason(body.reason) })
  if (logErr) console.error('account_deletions insert failed (continuing)', logErr.message)
  const { error } = await db.auth.admin.deleteUser(user.id)
  if (error) throw error
  console.log('account deleted') // never log ids or emails
  return { ok: true }
}))

async function purge(db: ReturnType<typeof adminClient>, bucket: string, uid: string) {
  for (let round = 0; round < 100; round++) {
    const { data, error } = await db.storage.from(bucket).list(uid, { limit: 1000 })
    if (error) throw error
    if (!data?.length) return
    const { error: rmErr } = await db.storage.from(bucket).remove(data.map(f => `${uid}/${f.name}`))
    if (rmErr) throw rmErr
  }
  throw new Error(`could not empty ${bucket}/${uid}`)
}
